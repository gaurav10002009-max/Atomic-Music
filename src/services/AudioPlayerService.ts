import { Platform, ToastAndroid } from 'react-native';
import TrackPlayer, { AppKilledPlaybackBehavior, Capability, Event } from 'react-native-track-player';
import { UnifiedTrack } from '../providers/types';
import { usePlayerStore } from '../store/playerStore';
import { attachPlaybackHandlers, playbackService } from './playbackService';
import { applyRepeatMode } from './playerControls';
import { appendTracks, ensureUpNext, resetRadio } from './RadioService';
import { getGeneration, runQueueTask, syncStoreFromPlayer, toQueueItem } from './playerQueue';
import { invalidateStream, resolveStream } from './StreamResolver';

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
let errorRecoveryAttached = false;
let lastRecoveredId: string | null = null;

const attachPlaybackErrorRecovery = () => {
    if (errorRecoveryAttached) return;
    errorRecoveryAttached = true;

    TrackPlayer.addEventListener(Event.PlaybackError, async () => {
        const store = usePlayerStore.getState();
        const active = store.currentTrack;
        if (!active || lastRecoveredId === active.id) return;
        lastRecoveredId = active.id;

        try {
            await invalidateStream(active);
            const fallback = await resolveStream(active, { force: true });
            if (!fallback) return;

            const gen = getGeneration();
            await runQueueTask(async () => {
                if (gen !== getGeneration()) return;
                const activeIndex = await TrackPlayer.getActiveTrackIndex();
                const queue = await TrackPlayer.getQueue();
                const baseItem = toQueueItem(active, fallback);
                const trackWithHeaders = {
                    ...baseItem,
                    headers: fallback.userAgent
                        ? { ...(baseItem.headers ?? {}), 'User-Agent': fallback.userAgent }
                        : baseItem.headers,
                    userAgent: fallback.userAgent ?? baseItem.userAgent,
                };
                if (activeIndex !== undefined && activeIndex >= 0 && activeIndex < queue.length) {
                    await TrackPlayer.remove(activeIndex);
                    await TrackPlayer.add(trackWithHeaders, activeIndex);
                    await TrackPlayer.skip(activeIndex);
                } else {
                    await TrackPlayer.reset();
                    await TrackPlayer.add(trackWithHeaders);
                }
                await TrackPlayer.play();
            });
            await syncStoreFromPlayer();
        } catch (err) {
            console.warn('[player] error recovery failed:', err);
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
            android: {
                appKilledPlaybackBehavior: AppKilledPlaybackBehavior.ContinuePlayback,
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

const notify = (message: string) => {
    if (Platform.OS === 'android') ToastAndroid.show(message, ToastAndroid.SHORT);
    else console.warn(message);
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
        let stream = null;
        for (const candidate of candidates) {
            stream = await resolveStream(candidate);
            if (gen !== getGeneration()) return;
            if (stream) {
                chosen = candidate;
                break;
            }
        }
        if (!chosen || !stream) {
            notify(`Couldn't play "${track.title}"`);
            usePlayerStore.getState().setIsPlaying(false);
            return;
        }

        const resolved = stream;
        const first = chosen;
        await runQueueTask(async () => {
            if (gen !== getGeneration()) return;
            await TrackPlayer.reset();
            const item = toQueueItem(first, resolved);
            await TrackPlayer.add({
                ...item,
                headers: resolved.userAgent
                    ? { ...(item.headers ?? {}), 'User-Agent': resolved.userAgent }
                    : item.headers,
                userAgent: resolved.userAgent ?? item.userAgent,
            });
            await applyRepeatMode(usePlayerStore.getState().repeatMode);
            await TrackPlayer.play();
        });
        await syncStoreFromPlayer();

        const rest = tracksAfter(first, queueList);
        appendTracks(rest, gen)
            .then(() => ensureUpNext(3))
            .catch((error) => console.warn('[player] background queueing failed:', error));
    } catch (error) {
        console.error('[player] playTrack failed:', error);
        usePlayerStore.getState().setIsPlaying(false);
    }
};
