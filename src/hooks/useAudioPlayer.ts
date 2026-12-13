import { useEffect } from 'react';
import {
    Event,
    State,
    usePlaybackState,
    useProgress,
    useTrackPlayerEvents,
} from 'react-native-track-player';
import { usePlayerStore } from '../store/playerStore';
import {
    cycleRepeatMode,
    playTrack,
    seekTo,
    shuffleUpNext,
    skipToNext,
    skipToPrevious,
    skipToQueueIndex,
    togglePlayPause,
} from '../services/AudioPlayerService';
import { syncStoreFromPlayer } from '../services/playerQueue';

/** Mount once at the app root: mirrors native player state into the store for every screen. */
export const usePlayerSync = () => {
    const { state } = usePlaybackState();

    useEffect(() => {
        if (state === undefined) return;
        const playing = state === State.Playing || state === State.Buffering || state === State.Loading;
        usePlayerStore.getState().setIsPlaying(playing);
    }, [state]);

    useTrackPlayerEvents([Event.PlaybackActiveTrackChanged, Event.PlaybackQueueEnded], () => {
        void syncStoreFromPlayer();
    });

    useEffect(() => {
        void syncStoreFromPlayer();
    }, []);
};

/** Store state + actions (no progress, so it doesn't re-render every tick). */
export const useAudioPlayer = () => {
    const currentTrack = usePlayerStore((s) => s.currentTrack);
    const isPlaying = usePlayerStore((s) => s.isPlaying);
    const queue = usePlayerStore((s) => s.queue);
    const queueIndex = usePlayerStore((s) => s.queueIndex);
    const repeatMode = usePlayerStore((s) => s.repeatMode);
    return {
        currentTrack,
        isPlaying,
        queue,
        queueIndex,
        repeatMode,
        playTrack,
        togglePlayPause,
        skipToNext,
        skipToPrevious,
        seekTo,
        cycleRepeatMode,
        shuffleUpNext,
        skipToQueueIndex,
    };
};

export const usePlaybackProgress = (intervalMs = 500) => {
    const { position, duration } = useProgress(intervalMs);
    return { position, duration };
};
