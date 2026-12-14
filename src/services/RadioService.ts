import TrackPlayer, { State, Track } from 'react-native-track-player';
import { providerRegistry } from '../providers/ProviderRegistry';
import { UnifiedTrack } from '../providers/types';
import { useExtraPrefsStore } from '../store/extraPreferencesStore';
import { usePlayerStore } from '../store/playerStore';
import {
    bumpGeneration,
    fromQueueItem,
    getGeneration,
    runQueueTask,
    syncStoreFromPlayer,
    toQueueItem,
} from './playerQueue';
import { resolveStream } from './StreamResolver';

const DESIRED_UPCOMING = 5;
const BUFFER_LOW = 6;

let radioBuffer: UnifiedTrack[] = [];

/** Single source of truth for Autoplay: the same persisted flag the Settings toggle and the queue pill write. */
const isAutoplayEnabled = (): boolean => useExtraPrefsStore.getState().autoplay === true;

/** Start a fresh play session: cancels pending background queue work and drops the radio buffer. */
export const resetRadio = (): number => {
    radioBuffer = [];
    return bumpGeneration();
};

/** Resolve streams (3 at a time, order preserved) and append the playable ones to the native queue. */
const addResolvedTracks = async (tracks: UnifiedTrack[], gen: number): Promise<number> => {
    const queue = await TrackPlayer.getQueue();
    const existing = new Set(queue.map((q) => String(q.id)));
    const fresh = tracks.filter((t) => !existing.has(t.id));
    let added = 0;
    for (let i = 0; i < fresh.length; i += 3) {
        if (gen !== getGeneration()) break;
        const chunk = fresh.slice(i, i + 3);
        const streams = await Promise.all(chunk.map((t) => resolveStream(t).catch(() => null)));
        const items: Track[] = [];
        chunk.forEach((t, j) => {
            const stream = streams[j];
            if (stream) items.push(toQueueItem(t, stream));
        });
        if (items.length > 0 && gen === getGeneration()) {
            await TrackPlayer.add(items);
            added += items.length;
        }
    }
    return added;
};

export const appendTracks = (tracks: UnifiedTrack[], gen: number = getGeneration()): Promise<number> =>
    runQueueTask(async () => {
        if (gen !== getGeneration() || tracks.length === 0) return 0;
        const added = await addResolvedTracks(tracks, gen);
        await syncStoreFromPlayer();
        return added;
    });

/**
 * Autoplay: keep a few related songs queued after the current one so playback never stops.
 * Related songs come from JioSaavn recommendations + YouTube Music radio, seeded by the last queued track.
 * Hard rule: when Autoplay is off nothing is ever appended here (checked again inside the queue task
 * and after every await, so toggling it off mid-flight also cancels the top-up).
 */
export const ensureUpNext = async (minRemaining = 3): Promise<void> => {
    if (!isAutoplayEnabled()) {
        radioBuffer = [];
        return;
    }
    await runQueueTask(async () => {
        if (!isAutoplayEnabled()) return;
        const gen = getGeneration();
        const [queue, index] = await Promise.all([
            TrackPlayer.getQueue(),
            TrackPlayer.getActiveTrackIndex(),
        ]);
        if (queue.length === 0) return;
        const remaining = queue.length - 1 - (index ?? queue.length - 1);
        if (remaining >= minRemaining) return;

        if (radioBuffer.length < BUFFER_LOW) {
            const seed = fromQueueItem(queue[queue.length - 1]);
            const inQueue = new Set(queue.map((q) => String(q.id)));
            const buffered = new Set(radioBuffer.map((t) => t.id));
            try {
                const related = await providerRegistry.getRelated(seed, 30);
                if (gen !== getGeneration() || !isAutoplayEnabled()) return;
                for (const t of related) {
                    if (!inQueue.has(t.id) && !buffered.has(t.id)) radioBuffer.push(t);
                }
            } catch (error) {
                console.warn('[radio] related lookup failed:', error);
            }
        }

        let need = DESIRED_UPCOMING - remaining;
        let rounds = 0;
        while (need > 0 && radioBuffer.length > 0 && rounds < 3 && gen === getGeneration() && isAutoplayEnabled()) {
            const batch = radioBuffer.splice(0, 4);
            need -= await addResolvedTracks(batch, gen);
            rounds++;
        }
        await syncStoreFromPlayer();
    });
};

/** Queue finished before the next song was ready: top up (Autoplay only), then continue or stop cleanly. */
export const handleQueueEnded = async (): Promise<void> => {
    if (isAutoplayEnabled()) await ensureUpNext(1);
    const [queue, index, playback] = await Promise.all([
        TrackPlayer.getQueue(),
        TrackPlayer.getActiveTrackIndex(),
        TrackPlayer.getPlaybackState(),
    ]);
    if (index !== undefined && index < queue.length - 1 && playback.state === State.Ended) {
        await TrackPlayer.skipToNext();
        await TrackPlayer.play();
        return;
    }
    if (!isAutoplayEnabled()) {
        // Autoplay off and nothing left to play: stop cleanly after the last queued song.
        await TrackPlayer.pause().catch(() => undefined);
        usePlayerStore.getState().setIsPlaying(false);
        await syncStoreFromPlayer();
    }
};

/** One-shot shuffle of everything after the current song. */
export const shuffleUpNext = (): Promise<void> =>
    runQueueTask(async () => {
        const [queue, index] = await Promise.all([
            TrackPlayer.getQueue(),
            TrackPlayer.getActiveTrackIndex(),
        ]);
        const upcoming = queue.slice((index ?? -1) + 1);
        if (upcoming.length < 2) return;
        for (let i = upcoming.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [upcoming[i], upcoming[j]] = [upcoming[j], upcoming[i]];
        }
        await TrackPlayer.removeUpcomingTracks();
        await TrackPlayer.add(upcoming);
        await syncStoreFromPlayer();
    });
