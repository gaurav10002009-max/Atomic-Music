import { useEffect } from 'react';
import TrackPlayer, {
    Event,
    State,
    usePlaybackState,
    useProgress,
    useTrackPlayerEvents,
} from 'react-native-track-player';
import {
    applyRepeatMode,
    playTrack,
    seekTo,
    skipToNext,
    skipToPrevious,
    togglePlayPause,
} from '../services/AudioPlayerService';
import { usePlayerStore } from '../store/playerStore';

export const useAudioPlayer = () => {
    const playbackState = usePlaybackState();
    const progress = useProgress(500);
    const {
        currentTrack,
        queue,
        isPlaying,
        shuffle,
        repeatMode,
        setCurrentTrack,
        setIsPlaying,
        toggleShuffle,
        cycleRepeatMode,
    } = usePlayerStore();

    useEffect(() => {
        const playing = playbackState.state === State.Playing;
        if (playing !== isPlaying) {
            setIsPlaying(playing);
        }
    }, [playbackState.state, isPlaying, setIsPlaying]);

    useTrackPlayerEvents([Event.PlaybackActiveTrackChanged], async (event) => {
        if (event.index !== undefined && queue[event.index]) {
            setCurrentTrack(queue[event.index]);
        } else {
            const active = await TrackPlayer.getActiveTrack();
            if (!active) {
                setCurrentTrack(null);
            }
        }
    });

    const handleCycleRepeat = async () => {
        cycleRepeatMode();
        const nextMode = usePlayerStore.getState().repeatMode;
        await applyRepeatMode(nextMode);
    };

    return {
        currentTrack,
        queue,
        isPlaying,
        shuffle,
        repeatMode,
        position: progress.position,
        duration: progress.duration || currentTrack?.duration || 0,
        playTrack,
        togglePlayPause,
        skipToNext,
        skipToPrevious,
        seekTo,
        toggleShuffle,
        cycleRepeatMode: handleCycleRepeat,
    };
};
