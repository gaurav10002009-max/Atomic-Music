import { Platform, ToastAndroid } from 'react-native';
import TrackPlayer, { AppKilledPlaybackBehavior, Capability } from 'react-native-track-player';
import { UnifiedTrack } from '../providers/types';
import { usePlayerStore } from '../store/playerStore';
import { attachPlaybackHandlers, playbackService } from './playbackService';
import { appendTracks, ensureUpNext, resetRadio } from './RadioService';
import { getGeneration, runQueueTask, syncStoreFromPlayer, toQueueItem } from './playerQueue';
import { resolveStream } from './StreamResolver';

export { playbackService };
export {
    applyRepeatMode,
    cycleRepeatMode,
    seekTo,
    setPlaybackRate,
    skipToNext,
    skipToPrevious,
    skipToQueueIndex,
    togglePlayPause,
} from './playerControls';
export { shuffleUpNext } from './RadioService';

let setupPromise: Promise<boolean> | null = null;

const doSetup = async (): Promise<boolean> => {
    try {
        await TrackPlayer.setupPlayer({ autoHandleInterruptions: true });
    } catch (error: any) {
        const message = String(error?.message ?? error);
        // Already initialized (e.g. duplicate call) counts as success.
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

    // Notification / lock-screen controls + autoplay, in this JS runtime as well as the headless one.
    attachPlaybackHandlers();
    return true;
};

// Single-flight setup: App startup and playTrack() share the same promise.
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

/**
 * Start playing `track` as fast as possible (only its stream is resolved up front), then queue the
 * rest of `queueList` after it and keep topping up with related songs ("Up Next" radio).
 * Without a `queueList`, playback becomes a radio seeded by this track.
 */
export const playTrack = async (track: UnifiedTrack, queueList?: UnifiedTrack[]): Promise<void> => {
    const ready = await setupPlayer();
    if (!ready) {
        notify('Audio player is unavailable');
        return;
    }

    const gen = resetRadio();
    const store = usePlayerStore.getState();
    store.setCurrentTrack(track); // instant mini-player feedback
    store.setIsPlaying(true);

    try {
        const following = tracksAfter(track, queueList);
        const candidates = [track, ...following.slice(0, 2)];
        let chosen: UnifiedTrack | null = null;
        let stream = null;
        for (const candidate of candidates) {
            stream = await resolveStream(candidate);
            if (gen !== getGeneration()) return; // a newer play request took over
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
            await TrackPlayer.add(toQueueItem(first, resolved));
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
