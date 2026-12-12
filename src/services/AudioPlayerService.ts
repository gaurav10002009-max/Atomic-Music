import TrackPlayer, {
    AppKilledPlaybackBehavior,
    Capability,
    Event,
    RepeatMode as TPRepeatMode,
    State,
    Track,
} from 'react-native-track-player';
import { UnifiedTrack } from '../providers/types';
import { RepeatMode, usePlayerStore } from '../store/playerStore';
import { playbackTracker } from './PlaybackTrackerService';

let setupPromise: Promise<boolean> | null = null;

export const playbackService = async () => {
    TrackPlayer.addEventListener(Event.RemotePause, () => {
        TrackPlayer.pause();
    });

    TrackPlayer.addEventListener(Event.RemotePlay, () => {
        TrackPlayer.play();
    });

    TrackPlayer.addEventListener(Event.RemoteNext, () => {
        TrackPlayer.skipToNext();
    });

    TrackPlayer.addEventListener(Event.RemotePrevious, () => {
        TrackPlayer.skipToPrevious();
    });

    TrackPlayer.addEventListener(Event.RemoteStop, () => {
        TrackPlayer.reset();
    });

    TrackPlayer.addEventListener(Event.RemoteSeek, (event) => {
        TrackPlayer.seekTo(event.position);
    });
};

const doSetup = async (): Promise<boolean> => {
    try {
        await TrackPlayer.setupPlayer({ autoHandleInterruptions: true });
    } catch (error: any) {
        const message = String(error?.message ?? error);
        // Already initialized (e.g. fast refresh / duplicate call) counts as success.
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
                Capability.SeekTo,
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
        // Player exists; options failing must not block playback.
        console.warn('TrackPlayer.updateOptions failed:', error);
    }

    return true;
};

// Single-flight setup: App startup and playTrack() share the same promise.
// A failed setup clears the cache so a later call can retry.
export const setupPlayer = (): Promise<boolean> => {
    if (!setupPromise) {
        setupPromise = doSetup().then((ok) => {
            if (!ok) {
                setupPromise = null;
            }
            return ok;
        });
    }
    return setupPromise;
};

const toTrackPlayerItem = (track: UnifiedTrack): Track => ({
    id: track.id,
    url: track.localPath || track.streamUrl,
    title: track.title,
    artist: track.artist,
    album: track.album,
    artwork: track.artworkUrl,
    duration: track.duration,
});

export const playTrack = async (track: UnifiedTrack, queueList?: UnifiedTrack[]) => {
    try {
        const ready = await setupPlayer();
        if (!ready) return;

        const store = usePlayerStore.getState();
        const tracksToQueue = queueList && queueList.length > 0 ? queueList : [track];
        const startIndex = Math.max(
            0,
            tracksToQueue.findIndex((t) => t.id === track.id)
        );

        await TrackPlayer.reset();
        await TrackPlayer.add(tracksToQueue.map(toTrackPlayerItem));
        if (startIndex > 0) {
            await TrackPlayer.skip(startIndex);
        }
        await TrackPlayer.play();

        store.setQueue(tracksToQueue);
        store.setCurrentTrack(track);
        store.setIsPlaying(true);
        await playbackTracker.onTrackStarted(track);
    } catch (error) {
        console.error('playTrack failed:', error);
    }
};

export const togglePlayPause = async () => {
    try {
        const ready = await setupPlayer();
        if (!ready) return;

        const playbackState = await TrackPlayer.getPlaybackState();
        if (playbackState.state === State.Playing) {
            await TrackPlayer.pause();
            usePlayerStore.getState().setIsPlaying(false);
        } else {
            await TrackPlayer.play();
            usePlayerStore.getState().setIsPlaying(true);
        }
    } catch (error) {
        console.error('togglePlayPause failed:', error);
    }
};

export const skipToNext = async () => {
    try {
        await TrackPlayer.skipToNext();
        const activeIndex = await TrackPlayer.getActiveTrackIndex();
        if (activeIndex !== undefined) {
            const queue = usePlayerStore.getState().queue;
            if (queue[activeIndex]) {
                usePlayerStore.getState().setCurrentTrack(queue[activeIndex]);
            }
        }
    } catch {
        // End of queue
    }
};

export const skipToPrevious = async () => {
    try {
        await TrackPlayer.skipToPrevious();
        const activeIndex = await TrackPlayer.getActiveTrackIndex();
        if (activeIndex !== undefined) {
            const queue = usePlayerStore.getState().queue;
            if (queue[activeIndex]) {
                usePlayerStore.getState().setCurrentTrack(queue[activeIndex]);
            }
        }
    } catch {
        try {
            await TrackPlayer.seekTo(0);
        } catch {
            // ignore
        }
    }
};

export const seekTo = async (seconds: number) => {
    try {
        await TrackPlayer.seekTo(seconds);
    } catch (error) {
        console.warn('seekTo failed:', error);
    }
};

export const addTrackToQueue = async (track: UnifiedTrack) => {
    try {
        const ready = await setupPlayer();
        if (!ready) return;

        await TrackPlayer.add(toTrackPlayerItem(track));
        usePlayerStore.getState().addToQueue(track);
    } catch (error) {
        console.error('addTrackToQueue failed:', error);
    }
};

export const applyRepeatMode = async (mode: RepeatMode) => {
    const map: Record<RepeatMode, TPRepeatMode> = {
        off: TPRepeatMode.Off,
        track: TPRepeatMode.Track,
        queue: TPRepeatMode.Queue,
    };
    try {
        await TrackPlayer.setRepeatMode(map[mode]);
    } catch (error) {
        console.warn('applyRepeatMode failed:', error);
    }
};

export const setPlaybackRate = async (rate: number) => {
    try {
        await TrackPlayer.setRate(rate);
    } catch (error) {
        console.warn('setPlaybackRate failed:', error);
    }
};
