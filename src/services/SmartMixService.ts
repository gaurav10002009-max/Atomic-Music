import { getDatabase } from '../db/database';
import { getCache, setCache } from '../db/queries/cache';
import { mapRowToTrack } from '../db/queries/tracks';
import { providerRegistry } from '../providers/ProviderRegistry';
import { UnifiedTrack } from '../providers/types';
import { settle, withTimeout } from '../utils/async';
import { sameSong } from '../utils/text';
import { getTimeOfDay } from './PlaybackTrackerService';

export interface SmartMix {
    id: string;
    title: string;
    subtitle: string;
    tracks: UnifiedTrack[];
    artworkUrl?: string;
}

const PROVIDERS = "t.provider_id IN ('saavn', 'ytmusic')";
const MIN_TRACKS = 3;
const DISCOVERY_TTL_MS = 6 * 60 * 60 * 1000;

const withArtwork = (mix: Omit<SmartMix, 'artworkUrl'>): SmartMix => ({
    ...mix,
    artworkUrl: mix.tracks.find((t) => t.artworkUrl)?.artworkUrl,
});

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

const getMostPlayed = async (limit: number, timeOfDay?: string): Promise<UnifiedTrack[]> => {
    try {
        const db = await getDatabase();
        const rows = await db.getAllAsync(
            `SELECT t.*, COUNT(*) AS plays, MAX(h.played_at) AS last_played
             FROM playback_history h JOIN tracks t ON t.id = h.track_id
             WHERE ${PROVIDERS} AND h.was_skipped_early = 0
               ${timeOfDay ? 'AND h.time_of_day = ?' : ''}
             GROUP BY t.id ORDER BY plays DESC, last_played DESC LIMIT ?;`,
            timeOfDay ? [timeOfDay, limit] : [limit]
        );
        return rows.map(mapRowToTrack);
    } catch {
        return [];
    }
};

const TIME_TITLES: Record<string, string> = {
    morning: 'Morning Mix',
    afternoon: 'Afternoon Mix',
    evening: 'Evening Mix',
    night: 'Late Night Mix',
};

/** Instant mixes built purely from the on-device listening history (no network, no keys). */
export const buildLocalMixes = async (): Promise<SmartMix[]> => {
    const mixes: SmartMix[] = [];
    const heavy = await getMostPlayed(25);
    if (heavy.length >= MIN_TRACKS) {
        mixes.push(
            withArtwork({
                id: 'heavy-rotation',
                title: 'Heavy Rotation',
                subtitle: 'Your most played',
                tracks: heavy,
            })
        );
    }

    const timeOfDay = getTimeOfDay();
    const timed = await getMostPlayed(25, timeOfDay);
    const overlap = timed.filter((t) => heavy.some((h) => h.id === t.id)).length;
    if (timed.length >= MIN_TRACKS && overlap < timed.length * 0.8) {
        mixes.push(
            withArtwork({
                id: `time-${timeOfDay}`,
                title: TIME_TITLES[timeOfDay] ?? 'Your Mix',
                subtitle: 'Based on when you listen',
                tracks: timed,
            })
        );
    }
    return mixes;
};

/** New music related to what you play most (JioSaavn + YouTube Music recommendations). Cached for 6h. */
export const buildDiscoveryMix = async (): Promise<SmartMix | null> => {
    const seeds = (await getMostPlayed(3)).slice(0, 3);
    if (seeds.length === 0) return null;

    const cacheKey = `mix:discovery:v1:${seeds.map((s) => s.id).join('|')}`;
    const cached = await getCache<SmartMix>(cacheKey);
    if (cached) return cached;

    const lists = await Promise.all(
        seeds.map((seed) =>
            settle(withTimeout(providerRegistry.getRelated(seed, 15), 12000), [] as UnifiedTrack[])
        )
    );
    const heard = new Set((await getMostPlayed(200)).map((t) => t.id));
    const tracks: UnifiedTrack[] = [];
    for (let i = 0; i < 15; i++) {
        for (const list of lists) {
            const candidate = list[i];
            if (
                candidate &&
                !heard.has(candidate.id) &&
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
