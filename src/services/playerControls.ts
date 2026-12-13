import TrackPlayer, { RepeatMode as TPRepeatMode, State } from 'react-native-track-player';
import { RepeatMode, usePlayerStore } from '../store/playerStore';
import { runQueueTask, syncStoreFromPlayer } from './playerQueue';
import { ensureUpNext } from './RadioService';

const isActive = (state: State | undefined): boolean =>
    state === State.Playing || state === State.Buffering || state === State.Loading;

export const togglePlayPause = async (): Promise<void> => {
    try {
        const { state } = await TrackPlayer.getPlaybackState();
        if (isActive(state)) {
            await TrackPlayer.pause();
            usePlayerStore.getState().setIsPlaying(false);
        } else {
            await TrackPlayer.play();
            usePlayerStore.getState().setIsPlaying(true);
        }
    } catch (error) {
        console.warn('[player] togglePlayPause failed:', error);
    }
};

export const skipToNext = async (): Promise<void> => {
    try {
        await ensureUpNext(1);
        await TrackPlayer.skipToNext();
        await TrackPlayer.play();
    } catch (error) {
        console.warn('[player] skipToNext failed:', error);
    }
};

export const skipToPrevious = async (): Promise<void> => {
    try {
        const [{ position }, index] = await Promise.all([
            TrackPlayer.getProgress(),
            TrackPlayer.getActiveTrackIndex(),
        ]);
        if (position > 3 || index === undefined || index <= 0) {
            await TrackPlayer.seekTo(0);
        } else {
            await TrackPlayer.skipToPrevious();
        }
        await TrackPlayer.play();
    } catch (error) {
        console.warn('[player] skipToPrevious failed:', error);
    }
};

export const seekTo = async (seconds: number): Promise<void> => {
    try {
        await TrackPlayer.seekTo(Math.max(0, seconds));
    } catch (error) {
        console.warn('[player] seekTo failed:', error);
    }
};

export const skipToQueueIndex = async (index: number): Promise<void> => {
    try {
        await TrackPlayer.skip(index);
        await TrackPlayer.play();
    } catch (error) {
        console.warn('[player] skip failed:', error);
    }
};

export const applyRepeatMode = async (mode: RepeatMode): Promise<void> => {
    const map: Record<RepeatMode, TPRepeatMode> = {
        off: TPRepeatMode.Off,
        track: TPRepeatMode.Track,
        queue: TPRepeatMode.Queue,
    };
    try {
        await TrackPlayer.setRepeatMode(map[mode]);
    } catch (error) {
        console.warn('[player] setRepeatMode failed:', error);
    }
};

export const cycleRepeatMode = async (): Promise<void> => {
    usePlayerStore.getState().cycleRepeatMode();
    await applyRepeatMode(usePlayerStore.getState().repeatMode);
};

export const shuffleUpNext = async (): Promise<void> => {
    try {
        await ensureUpNext(3).catch(() => undefined);
        await runQueueTask(async () => {
            const [queue, activeIndex] = await Promise.all([
                TrackPlayer.getQueue(),
                TrackPlayer.getActiveTrackIndex(),
            ]);
            if (activeIndex === undefined || activeIndex < 0) return;

            const upcoming = queue.slice(activeIndex + 1);
            if (upcoming.length <= 1) {
                usePlayerStore.getState().setIsShuffled(true);
                return;
            }

            const shuffled = [...upcoming];
            for (let i = shuffled.length - 1; i > 0; i--) {
                const j = Math.floor(Math.random() * (i + 1));
                [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
            }

            const indicesToRemove: number[] = [];
            for (let i = activeIndex + 1; i < queue.length; i++) {
                indicesToRemove.push(i);
            }
            await TrackPlayer.remove(indicesToRemove);
            await TrackPlayer.add(shuffled);
        });
        await syncStoreFromPlayer();
        usePlayerStore.getState().setIsShuffled(true);
    } catch (error) {
        console.warn('[player] shuffleUpNext failed:', error);
    }
};

export const setPlaybackRate = async (rate: number): Promise<void> => {
    try {
        await TrackPlayer.setRate(rate);
    } catch (error) {
        console.warn('[player] setRate failed:', error);
    }
};
