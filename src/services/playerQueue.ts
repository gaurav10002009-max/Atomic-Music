import TrackPlayer, { Track } from 'react-native-track-player';
import { ProviderId, UnifiedTrack } from '../providers/types';
import { usePlayerStore } from '../store/playerStore';
import type { ResolvedStream } from './StreamResolver';

export const toQueueItem = (track: UnifiedTrack, stream: ResolvedStream): Track => ({
    id: track.id,
    url: stream.url,
    title: track.title,
    artist: track.artist,
    album: track.album,
    artwork: track.artworkUrl,
    duration: track.duration > 0 ? track.duration : undefined,
    userAgent: stream.userAgent,
    // custom field: round-trips through the native player so the queue can be rebuilt as UnifiedTracks
    unifiedJson: JSON.stringify(track),
});

export const fromQueueItem = (item: Track): UnifiedTrack => {
    const json = item.unifiedJson;
    if (typeof json === 'string') {
        try {
            const parsed = JSON.parse(json) as UnifiedTrack;
            if (parsed && parsed.id) return parsed;
        } catch {
            // fall through to the metadata fallback
        }
    }
    const id = String(item.id ?? '');
    const sep = id.indexOf(':');
    return {
        id,
        providerId: (sep > 0 ? id.slice(0, sep) : 'saavn') as ProviderId,
        providerTrackId: sep > 0 ? id.slice(sep + 1) : id,
        title: item.title ?? 'Unknown',
        artist: item.artist ?? 'Unknown Artist',
        album: item.album,
        duration: item.duration ?? 0,
        artworkUrl: typeof item.artwork === 'string' ? item.artwork : undefined,
        streamUrl: '',
        isOffline: false,
    };
};

/** Mirror the native queue into the UI store. The native player is the source of truth. */
export const syncStoreFromPlayer = async (): Promise<void> => {
    try {
        const [queue, index] = await Promise.all([
            TrackPlayer.getQueue(),
            TrackPlayer.getActiveTrackIndex(),
        ]);
        const tracks = queue.map(fromQueueItem);
        const active = index !== undefined ? tracks[index] ?? null : null;
        usePlayerStore.getState().setQueueState(tracks, index ?? -1, active);
    } catch {
        // player not ready yet
    }
};

let writeChain: Promise<unknown> = Promise.resolve();

/** Queue mutations run one at a time so list-appends, radio top-ups and new plays never interleave. */
export const runQueueTask = <T>(task: () => Promise<T>): Promise<T> => {
    const next = writeChain.then(task, task);
    writeChain = next.catch(() => undefined);
    return next;
};

let generation = 0;
export const getGeneration = (): number => generation;
/** Invalidate all in-flight background queue work (called whenever a new play starts). */
export const bumpGeneration = (): number => ++generation;
