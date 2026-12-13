import { getDatabase } from '../db/database';
import { getCache, setCache } from '../db/queries/cache';
import { mapRowToTrack } from '../db/queries/tracks';
import { providerRegistry } from '../providers/ProviderRegistry';
import { UnifiedTrack } from '../providers/types';
import { settle, withTimeout } from '../utils/async';
import { sameSong } from '../utils/text';
import { ensureHistoryColumns, getTimeOfDay } from './PlaybackTrackerService';

export interface SmartMix {
    id: string;
    title: string;
    subtitle: string;
    tracks: UnifiedTrack[];
    artworkUrl?: string;
}

export interface ScoredArtist {
    name: string;
    score: number;
}

export interface TasteProfile {
    /** Artists ranked by recency-weighted score (skips subtract). */
    topArtists: ScoredArtist[];
    /** Tracks ranked by recency-weighted score: what you like right now. */
    topTracks: UnifiedTrack[];
    /** Tracks ranked by all-time score (no recency decay). */
    allTimeTracks: UnifiedTrack[];
    /** Tracks you favour at the current time of day. */
    timeOfDayTracks: UnifiedTrack[];
    /** Every track id that has ever been played (used to filter "new music"). */
    heardIds: Set<string>;
    totalEvents: number;
}

const PROVIDERS = "t.provider_id IN ('saavn', 'ytmusic')";
const MIN_TRACKS = 3;
const DISCOVERY_TTL_MS = 6 * 60 * 60 * 1000;
const HISTORY_LIMIT = 3000;

// Scoring: finished plays count fully, partial plays count less, early skips are penalised.
const SCORE_COMPLETED = 1.0;
const SCORE_PARTIAL = 0.65;
const SCORE_EARLY_SKIP = -1.2;
const RECENCY_HALF_LIFE_DAYS = 30;
const TIME_OF_DAY_BOOST = 1.5;

const withArtwork = (mix: Omit<SmartMix, 'artworkUrl'>): SmartMix => ({
    ...mix,
    artworkUrl: mix.tracks.find((t) => t.artworkUrl)?.artworkUrl,
});

const toMillis = (value: unknown): number => {
    const n = typeof value === 'number' ? value : Number(value);
    if (Number.isFinite(n) && n > 0) return n < 1e12 ? n * 1000 : n;
    const parsed = Date.parse(String(value));
    return Number.isFinite(parsed) ? parsed : Date.now();
};

/** "A, B & C feat. D" -> ["A", "B", "C", "D"]; the first name counts as the primary artist. */
export const splitArtists = (artist: string): string[] =>
    artist
        .split(/,|&|\bfeat\.?\b|\bft\.?\b|\bx\b|\band\b/i)
        .map((a) => a.trim())
        .filter((a) => a.length > 1);

export const getRecentlyPlayed = async (limit = 12): Promise<UnifiedTrack[]> => {
    try {
        const db = await getDatabase();
        const rows = await db.getAllAsync(
            `SELECT t.* FROM tracks t
             JOIN (SELECT track_id, MAX(played_at) AS last_played FROM playback_history GROUP BY track_id) h
               ON h.track_id = t.id
             WHERE ${PROVIDERS}
             ORDER BY h.last_played DESC LIMIT ?;`,
            [limit]
        );
        return rows.map(mapRowToTrack);
    } catch {
        return [];
    }
};

const loadHistoryRows = async (): Promise<any[]> => {
    await ensureHistoryColumns();
    const db = await getDatabase();
    const select = (withCompleted: boolean) =>
        `SELECT t.*, h.played_at AS h_played_at, h.time_of_day AS h_tod, h.was_skipped_early AS h_skip
                ${withCompleted ? ', h.completed AS h_completed' : ''}
         FROM playback_history h JOIN tracks t ON t.id = h.track_id
         WHERE ${PROVIDERS}
         ORDER BY h.played_at DESC LIMIT ${HISTORY_LIMIT};`;
    try {
        return await db.getAllAsync(select(true));
    } catch {
        return db.getAllAsync(select(false));
    }
};

interface TrackAgg {
    track: UnifiedTrack;
    recent: number;
    allTime: number;
    timeOfDay: number;
}

/**
 * Zero-API-key taste engine: scores every play in the local SQLite history.
 * Completed plays score up, partial plays score less, early skips (<30s) score negative;
 * recent plays and plays at the current time of day weigh more.
 */
export const getTasteProfile = async (): Promise<TasteProfile> => {
    const empty: TasteProfile = {
        topArtists: [],
        topTracks: [],
        allTimeTracks: [],
        timeOfDayTracks: [],
        heardIds: new Set(),
        totalEvents: 0,
    };
    let rows: any[];
    try {
        rows = await loadHistoryRows();
    } catch {
        return empty;
    }
    if (rows.length === 0) return empty;

    const now = Date.now();
    const currentTod = getTimeOfDay();
    const tracks = new Map<string, TrackAgg>();
    const artists = new Map<string, number>();

    for (const row of rows) {
        const track = mapRowToTrack(row);
        const skipped = Number(row.h_skip) === 1;
        const completed = row.h_completed === undefined ? !skipped : Number(row.h_completed) === 1;
        const base = skipped ? SCORE_EARLY_SKIP : completed ? SCORE_COMPLETED : SCORE_PARTIAL;

        const ageDays = Math.max(0, (now - toMillis(row.h_played_at)) / 86400000);
        const recency = Math.max(0.1, Math.pow(0.5, ageDays / RECENCY_HALF_LIFE_DAYS));
        const inTod = row.h_tod === currentTod;
        const recentScore = base * recency * (inTod ? TIME_OF_DAY_BOOST : 1);

        const agg = tracks.get(track.id) ?? { track, recent: 0, allTime: 0, timeOfDay: 0 };
        agg.recent += recentScore;
        agg.allTime += base;
        if (inTod) agg.timeOfDay += base;
        tracks.set(track.id, agg);

        splitArtists(track.artist ?? '').forEach((name, i) => {
            artists.set(name, (artists.get(name) ?? 0) + recentScore * (i === 0 ? 1 : 0.5));
        });
    }

    const list = [...tracks.values()];
    const ranked = (key: 'recent' | 'allTime' | 'timeOfDay') =>
        list
            .filter((a) => a[key] > 0)
            .sort((a, b) => b[key] - a[key])
            .map((a) => a.track);

    return {
        topArtists: [...artists.entries()]
            .filter(([, score]) => score > 0)
            .sort((a, b) => b[1] - a[1])
            .map(([name, score]) => ({ name, score })),
        topTracks: ranked('recent'),
        allTimeTracks: ranked('allTime'),
        timeOfDayTracks: ranked('timeOfDay'),
        heardIds: new Set(list.map((a) => a.track.id)),
        totalEvents: rows.length,
    };
};

const TIME_TITLES: Record<string, string> = {
    morning: 'Morning Mix',
    afternoon: 'Afternoon Mix',
    evening: 'Evening Mix',
    night: 'Late Night Mix',
};

export const timeOfDayTitle = (): string => TIME_TITLES[getTimeOfDay()] ?? 'Your Mix';

/** Instant mixes built purely from on-device listening history (no network, no keys). */
export const buildLocalMixes = async (): Promise<SmartMix[]> => {
    const profile = await getTasteProfile();
    const mixes: SmartMix[] = [];
    if (profile.allTimeTracks.length >= MIN_TRACKS) {
        mixes.push(
            withArtwork({
                id: 'replay-all-time',
                title: 'Replay: All Time',
                subtitle: 'Your all-time favourites',
                tracks: profile.allTimeTracks.slice(0, 30),
            })
        );
    }
    const timed = profile.timeOfDayTracks;
    const overlap = timed.filter((t) => profile.allTimeTracks.slice(0, 30).some((h) => h.id === t.id)).length;
    if (timed.length >= MIN_TRACKS && overlap < Math.min(timed.length, 30) * 0.8) {
        mixes.push(
            withArtwork({
                id: `time-${getTimeOfDay()}`,
                title: timeOfDayTitle(),
                subtitle: 'Based on when you listen',
                tracks: timed.slice(0, 30),
            })
        );
    }
    return mixes;
};

/** New music related to what you like most (JioSaavn + YouTube Music recommendations). Cached for 6h. */
export const buildDiscoveryMix = async (): Promise<SmartMix | null> => {
    const profile = await getTasteProfile();
    const seeds = profile.topTracks.slice(0, 3);
    if (seeds.length === 0) return null;

    const cacheKey = `mix:discovery:v2:${seeds.map((s) => s.id).join('|')}`;
    const cached = await getCache<SmartMix>(cacheKey);
    if (cached) return cached;

    const lists = await Promise.all(
        seeds.map((seed) =>
            settle(withTimeout(providerRegistry.getRelated(seed, 15), 12000), [] as UnifiedTrack[])
        )
    );
    const tracks: UnifiedTrack[] = [];
    for (let i = 0; i < 15; i++) {
        for (const list of lists) {
            const candidate = list[i];
            if (
                candidate &&
                !profile.heardIds.has(candidate.id) &&
                !tracks.some((t) => t.id === candidate.id || sameSong(t, candidate))
            ) {
                tracks.push(candidate);
            }
        }
    }
    if (tracks.length < 8) return null;

    const mix = withArtwork({
        id: 'discovery',
        title: 'Discovery Mix',
        subtitle: 'New music picked for you',
        tracks: tracks.slice(0, 30),
    });
    await setCache(cacheKey, mix, DISCOVERY_TTL_MS);
    return mix;
};
