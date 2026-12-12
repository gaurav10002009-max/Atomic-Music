import { useEffect, useState } from 'react';
import TrackPlayer from 'react-native-track-player';
import { usePlayerStore } from '../store/playerStore';

export type SleepTimerOption = 15 | 30 | 60 | 'end_of_track' | null;

export const useSleepTimer = () => {
    const [activeOption, setActiveOption] = useState<SleepTimerOption>(null);
    const [remainingSeconds, setRemainingSeconds] = useState<number>(0);
    const currentTrackId = usePlayerStore((s) => s.currentTrack?.id);

    useEffect(() => {
        if (activeOption === null || activeOption === 'end_of_track') {
            setRemainingSeconds(0);
            return;
        }

        setRemainingSeconds(activeOption * 60);
        const interval = setInterval(() => {
            setRemainingSeconds((prev) => {
                if (prev <= 1) {
                    clearInterval(interval);
                    TrackPlayer.pause();
                    usePlayerStore.getState().setIsPlaying(false);
                    setActiveOption(null);
                    return 0;
                }
                return prev - 1;
            });
        }, 1000);

        return () => clearInterval(interval);
    }, [activeOption]);

    useEffect(() => {
        // If end_of_track is active and track changes, pause playback
        if (activeOption === 'end_of_track' && currentTrackId) {
            return () => {
                TrackPlayer.pause();
                usePlayerStore.getState().setIsPlaying(false);
                setActiveOption(null);
            };
        }
        return undefined;
    }, [activeOption, currentTrackId]);

    return {
        activeOption,
        remainingSeconds,
        setSleepTimer: setActiveOption,
        cancelSleepTimer: () => setActiveOption(null),
    };
};
