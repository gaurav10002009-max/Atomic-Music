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

let isPlayerInitialized = false;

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

export const setupPlayer = async (): Promise<boolean> => {
    if (isPlayerInitialized) {
        return true;
    }

    try {
        await TrackPlayer.setupPlayer();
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
        isPlayerInitialized = true;
        return true;
    } catch (error) {
        console.error('Error setting up TrackPlayer:', error);
        return false;
    }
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
};

export const togglePlayPause = async () => {
    const playbackState = await TrackPlayer.getPlaybackState();
    if (playbackState.state === State.Playing) {
        await TrackPlayer.pause();
        usePlayerStore.getState().setIsPlaying(false);
    } else {
        await TrackPlayer.play();
        usePlayerStore.getState().setIsPlaying(true);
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
        await TrackPlayer.seekTo(0);
    }
};

export const seekTo = async (seconds: number) => {
    await TrackPlayer.seekTo(seconds);
};

export const addTrackToQueue = async (track: UnifiedTrack) => {
    const ready = await setupPlayer();
    if (!ready) return;

    await TrackPlayer.add(toTrackPlayerItem(track));
    usePlayerStore.getState().addToQueue(track);
};

export const applyRepeatMode = async (mode: RepeatMode) => {
    const map: Record<RepeatMode, TPRepeatMode> = {
        off: TPRepeatMode.Off,
        track: TPRepeatMode.Track,
        queue: TPRepeatMode.Queue,
    };
    await TrackPlayer.setRepeatMode(map[mode]);
};

export const setPlaybackRate = async (rate: number) => {
    await TrackPlayer.setRate(rate);
};
