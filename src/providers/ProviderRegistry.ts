import { settle, withTimeout } from '../utils/async';
import { primaryArtist, sameSong } from '../utils/text';
import { saavnProvider } from './SaavnProvider';
import { TrackCollection, UnifiedTrack } from './types';
import { ytMusicProvider } from './YTMusicProvider';

const interleave = (a: UnifiedTrack[], b: UnifiedTrack[]): UnifiedTrack[] => {
    const out: UnifiedTrack[] = [];
    for (let i = 0; i < Math.max(a.length, b.length); i++) {
        if (a[i]) out.push(a[i]);
        if (b[i]) out.push(b[i]);
    }
    return out;
};

/** Merge two ranked lists, dropping recordings already present (JioSaavn copy wins: it streams directly). */
const mergeUnique = (preferred: UnifiedTrack[], other: UnifiedTrack[]): UnifiedTrack[] => {
    const otherUnique = other.filter((o) => !preferred.some((p) => sameSong(p, o)));
    const merged = interleave(preferred, otherUnique);
    const out: UnifiedTrack[] = [];
    for (const t of merged) {
        if (!out.some((existing) => existing.id === t.id)) out.push(t);
    }
    return out;
};

export const providerRegistry = {
    /** Queries both catalogs in parallel; a slow or failing provider never blocks the other. */
    async search(query: string, limit = 24): Promise<UnifiedTrack[]> {
        const q = query.trim();
        if (!q) return [];
        const [saavn, yt] = await Promise.all([
            settle(withTimeout(saavnProvider.search(q, 20), 6000), [] as UnifiedTrack[]),
            settle(withTimeout(ytMusicProvider.search(q, 20), 6000), [] as UnifiedTrack[]),
        ]);
        return mergeUnique(saavn, yt).slice(0, limit);
    },

    async getTrending(limit = 25): Promise<UnifiedTrack[]> {
        const saavn = await settle(withTimeout(saavnProvider.getTrending(limit), 8000), [] as UnifiedTrack[]);
        if (saavn.length > 0) return saavn;
        return settle(withTimeout(ytMusicProvider.getCharts(limit), 8000), [] as UnifiedTrack[]);
    },

    async getCharts(count = 2): Promise<TrackCollection[]> {
        return settle(withTimeout(saavnProvider.getCharts(count), 9000), [] as TrackCollection[]);
    },

    /** "Up Next" candidates: JioSaavn recommendations + YouTube Music radio, with an artist-search safety net. */
    async getRelated(track: UnifiedTrack, limit = 25): Promise<UnifiedTrack[]> {
        const [saavn, yt] = await Promise.all([
            settle(withTimeout(saavnProvider.getRelated(track, limit), 6000), [] as UnifiedTrack[]),
            settle(withTimeout(ytMusicProvider.getRelated(track, limit), 7000), [] as UnifiedTrack[]),
        ]);
        let merged = mergeUnique(saavn, yt);
        if (merged.length < 5) {
            const fallback = await settle(
                withTimeout(saavnProvider.search(primaryArtist(track.artist), 25), 6000),
                [] as UnifiedTrack[]
            );
            merged = mergeUnique(merged, fallback);
        }
        return merged.filter((t) => t.id !== track.id && !sameSong(t, track)).slice(0, limit);
    },
};
