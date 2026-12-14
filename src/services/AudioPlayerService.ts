import { Platform, ToastAndroid } from 'react-native';
import TrackPlayer, { AppKilledPlaybackBehavior, Capability, Event } from 'react-native-track-player';
import { UnifiedTrack } from '../providers/types';
import { useExtraPrefsStore } from '../store/extraPreferencesStore';
import { usePlayerStore } from '../store/playerStore';
import { attachPlaybackHandlers, playbackService } from './playbackService';
import { applyRepeatMode } from './playerControls';
import { appendTracks, ensureUpNext, resetRadio } from './RadioService';
import { fromQueueItem, getGeneration, runQueueTask, syncStoreFromPlayer, toQueueItem } from './playerQueue';
import { startPlaybackTracking } from './PlaybackTrackerService';
import {
    ResolvedStream,
    getStreamSource,
    invalidateStream,
    preResolveStream,
    resolveFallbackStream,
    resolveStreamDetailed,
} from './StreamResolver';

export { playbackService };
export {
    applyRepeatMode,
    cycleRepeatMode,
    seekTo,
    setPlaybackRate,
    shuffleUpNext,
    skipToNext,
    skipToPrevious,
    skipToQueueIndex,
    togglePlayPause,
} from './playerControls';

let setupPromise: Promise<boolean> | null = null;

/** Visible failure feedback: nothing in the player fails silently. */
const notify = (message: string) => {
    console.warn(`[player] ${message}`);
    if (Platform.OS === 'android') ToastAndroid.show(message, ToastAndroid.LONG);
};

const describePlaybackError = (event: unknown): string => {
    const e = event as { message?: string; code?: string } | undefined;
    const parts = [e?.message, e?.code].filter((p): p is string => typeof p === 'string' && p.length > 0);
    return parts.length > 0 ? parts.join(' / ') : 'unknown playback error';
};

/** Queue item with the stream's own User-Agent (required for ANDROID_VR googlevideo URLs). */
const queueItemFor = (track: UnifiedTrack, stream: ResolvedStream) => {
    const item = toQueueItem(track, stream);
    return {
        ...item,
        headers: stream.userAgent
            ? { ...(item.headers ?? {}), 'User-Agent': stream.userAgent }
            : item.headers,
        userAgent: stream.userAgent ?? item.userAgent,
    };
};
let errorRecoveryAttached = false;
let lastRecoveredId: string | null = null;

/** Share of the current song after which the next song's stream is silently resolved and cached. */
const PRELOAD_RATIO = 0.75;
let prefetchAttached = false;
/** Index of the active track the next-track warm-up already ran for (reset once progress drops below 75%). */
let prefetchedForIndex = -1;

/**
 * Zero-gap transitions: at 75% progress resolve the NEXT queued track (cache hit when it is fresh). If the
 * resolved URL differs from the one baked into the queue item (expired / better source), the item is swapped
 * in place - added before the old one, then the old one removed - so the native queue never has a hole.
 */
const warmNextTrack = async (activeIndex: number): Promise<void> => {
    const gen = getGeneration();
    const queue = await TrackPlayer.getQueue();
    const nextItem = queue[activeIndex + 1];
    if (!nextItem) return;
    const next = fromQueueItem(nextItem);
    const stream = await preResolveStream(next);
    if (!stream || stream.url === nextItem.url || gen !== getGeneration()) return;

    await runQueueTask(async () => {
        if (gen !== getGeneration()) return;
        const [currentQueue, currentIndex] = await Promise.all([
            TrackPlayer.getQueue(),
            TrackPlayer.getActiveTrackIndex(),
        ]);
        if (currentIndex === undefined) return;
        const slot = currentIndex + 1;
        const existing = currentQueue[slot];
        // Queue changed while resolving (skip, reorder, new play): leave it alone.
        if (!existing || String(existing.id) !== next.id) return;
        await TrackPlayer.add(queueItemFor(next, stream), slot);
        await TrackPlayer.remove(slot + 1);
    });
    await syncStoreFromPlayer();
};

const attachNextTrackPrefetch = () => {
    if (prefetchAttached) return;
    prefetchAttached = true;

    TrackPlayer.addEventListener(Event.PlaybackProgressUpdated, (event) => {
        if (event.duration <= 0) return;
        if (event.position / event.duration < PRELOAD_RATIO) {
            prefetchedForIndex = -1;
            return;
        }
        if (prefetchedForIndex === event.track) return;
        prefetchedForIndex = event.track;
        warmNextTrack(event.track).catch((error) => console.warn('[player] next-track pre-resolve failed:', error));
    });
};

const attachPlaybackErrorRecovery = () => {
    if (errorRecoveryAttached) return;
    errorRecoveryAttached = true;

    TrackPlayer.addEventListener(Event.PlaybackError, async (event) => {
        const reason = describePlaybackError(event);
        const active = usePlayerStore.getState().currentTrack;
        if (!active) {
            notify(`Playback error: ${reason}`);
            return;
        }
        if (lastRecoveredId === active.id) {
            // The fallback source failed as well.
            notify(`Couldn't play "${active.title}": ${reason}`);
            usePlayerStore.getState().setIsPlaying(false);
            return;
        }
        lastRecoveredId = active.id;

        try {
            const failedSource = getStreamSource(active.id);
            await invalidateStream(active);
            // YouTube failed -> decrypted JioSaavn match immediately (and vice versa).
            const { stream: fallback, reasons } = await resolveFallbackStream(active, failedSource);
            if (!fallback) {
                notify(`Couldn't play "${active.title}": ${[reason, ...reasons].join('; ')}`);
                usePlayerStore.getState().setIsPlaying(false);
                return;
            }

            const gen = getGeneration();
            await runQueueTask(async () => {
                if (gen !== getGeneration()) return;
                const activeIndex = await TrackPlayer.getActiveTrackIndex();
                const queue = await TrackPlayer.getQueue();
                const item = queueItemFor(active, fallback);
                if (activeIndex !== undefined && activeIndex >= 0 && activeIndex < queue.length) {
                    await TrackPlayer.remove(activeIndex);
                    await TrackPlayer.add(item, activeIndex);
                    await TrackPlayer.skip(activeIndex);
                } else {
                    await TrackPlayer.reset();
                    await TrackPlayer.add(item);
                }
                await TrackPlayer.play();
            });
            await syncStoreFromPlayer();
        } catch (err) {
            notify(`Couldn't play "${active.title}": ${reason} (recovery failed: ${String((err as any)?.message ?? err)})`);
            usePlayerStore.getState().setIsPlaying(false);
        }
    });
};

const doSetup = async (): Promise<boolean> => {
    try {
        await TrackPlayer.setupPlayer({ autoHandleInterruptions: true });
    } catch (error: any) {
        const message = String(error?.message ?? error);
        if (!/already/i.test(message)) {
            console.error('Error setting up TrackPlayer:', error);
            return false;
        }
    }

    try {
        await TrackPlayer.updateOptions({
            // Drives the 75% next-track pre-resolve (cheap: one event every 2 s).
            progressUpdateEventInterval: 2,
            android: {
                appKilledPlaybackBehavior: AppKilledPlaybackBehavior.StopPlaybackAndRemoveNotification,
            },
            capabilities: [
                Capability.Play,
                Capability.Pause,
                Capability.SkipToNext,
                Capability.SkipToPrevious,
                Capability.Stop,
                Capability.SeekTo,
            ],
            compactCapabilities: [
                Capability.Play,
                Capability.Pause,
                Capability.SkipToNext,
                Capability.SkipToPrevious,
            ],
            notificationCapabilities: [
                Capability.Play,
                Capability.Pause,
                Capability.SkipToNext,
                Capability.SkipToPrevious,
                Capability.Stop,
                Capability.SeekTo,
            ],
        });
    } catch (error) {
        console.warn('TrackPlayer.updateOptions failed:', error);
    }

    attachPlaybackHandlers();
    attachPlaybackErrorRecovery();
    attachNextTrackPrefetch();
    startPlaybackTracking();
    await applyRepeatMode(usePlayerStore.getState().repeatMode);
    return true;
};

export const setupPlayer = (): Promise<boolean> => {
    if (!setupPromise) {
        setupPromise = doSetup().then((ok) => {
            if (!ok) setupPromise = null;
            return ok;
        });
    }
    return setupPromise;
};

const tracksAfter = (track: UnifiedTrack, list?: UnifiedTrack[]): UnifiedTrack[] => {
    if (!list || list.length === 0) return [];
    const index = list.findIndex((t) => t.id === track.id);
    return index >= 0 ? list.slice(index + 1) : list.filter((t) => t.id !== track.id);
};

export const playTrack = async (track: UnifiedTrack, queueList?: UnifiedTrack[]): Promise<void> => {
    const ready = await setupPlayer();
    if (!ready) {
        notify('Audio player is unavailable');
        return;
    }

    lastRecoveredId = null;
    const gen = resetRadio();
    const store = usePlayerStore.getState();
    store.setCurrentTrack(track);
    store.setIsPlaying(true);
    store.setIsShuffled(false);

    try {
        const following = tracksAfter(track, queueList);
        const candidates = [track, ...following.slice(0, 2)];
        let chosen: UnifiedTrack | null = null;
        let stream: ResolvedStream | null = null;
        const failures: string[] = [];
        for (const candidate of candidates) {
            const result = await resolveStreamDetailed(candidate);
            if (gen !== getGeneration()) return;
            if (result.stream) {
                chosen = candidate;
                stream = result.stream;
                break;
            }
            failures.push(`"${candidate.title}": ${result.reasons.join('; ') || 'no playable source'}`);
        }
        if (!chosen || !stream) {
            notify(`Couldn't play ${failures[0] ?? `"${track.title}"`}`);
            usePlayerStore.getState().setIsPlaying(false);
            return;
        }
        if (chosen.id !== track.id && failures.length > 0) {
            notify(`Skipped ${failures[0]}`);
        }

        const resolved = stream;
        const first = chosen;
        await runQueueTask(async () => {
            if (gen !== getGeneration()) return;
            await TrackPlayer.reset();
            await TrackPlayer.add(queueItemFor(first, resolved));
            await applyRepeatMode(usePlayerStore.getState().repeatMode);
            await TrackPlayer.play();
        });
        await syncStoreFromPlayer();

        const rest = tracksAfter(first, queueList);
        appendTracks(rest, gen)
            .then(() => {
                // Autoplay (Settings / queue pill): when off, playback ends after the supplied list.
                if (useExtraPrefsStore.getState().autoplay) return ensureUpNext(3);
            })
            .catch((error) => console.warn('[player] background queueing failed:', error));
    } catch (error) {
        console.error('[player] playTrack failed:', error);
        notify(`Couldn't play "${track.title}": ${String((error as any)?.message ?? error)}`);
        usePlayerStore.getState().setIsPlaying(false);
    }
};

const info = (message: string) => {
    if (Platform.OS === 'android') ToastAndroid.show(message, ToastAndroid.SHORT);
};

const insertIntoQueue = async (track: UnifiedTrack, mode: 'next' | 'last'): Promise<void> => {
    const ready = await setupPlayer();
    if (!ready) {
        notify('Audio player is unavailable');
        return;
    }
    if (!usePlayerStore.getState().currentTrack) {
        await playTrack(track);
        return;
    }
    try {
        // Instant confirmation (swipe-to-queue feels immediate); failures below replace it with an error toast.
        info(mode === 'next' ? 'Playing next' : 'Added to the end of the queue');
        const result = await resolveStreamDetailed(track);
        if (!result.stream) {
            notify(`Couldn't add \"${track.title}\": ${result.reasons.join('; ') || 'no playable source'}`);
            return;
        }
        const item = queueItemFor(track, result.stream);
        const gen = getGeneration();
        await runQueueTask(async () => {
            if (gen !== getGeneration()) return;
            const queue = await TrackPlayer.getQueue();
            const active = await TrackPlayer.getActiveTrackIndex();
            const at = mode === 'next' ? (active ?? -1) + 1 : queue.length;
            if (at >= queue.length) await TrackPlayer.add(item);
            else await TrackPlayer.add(item, at);
        });
        await syncStoreFromPlayer();
    } catch (error) {
        notify(`Couldn't add \"${track.title}\": ${String((error as any)?.message ?? error)}`);
    }
};

/** Inserts a track right after the one that is playing (or just plays it when nothing is). */
export const playNext = (track: UnifiedTrack) => insertIntoQueue(track, 'next');

/** Appends a track to the end of the queue. */
export const playLast = (track: UnifiedTrack) => insertIntoQueue(track, 'last');
