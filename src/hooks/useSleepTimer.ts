import { EmitterSubscription } from 'react-native';
import TrackPlayer, { Event } from 'react-native-track-player';
import { create } from 'zustand';
import { usePlayerStore } from '../store/playerStore';

export type SleepTimerOption = 15 | 30 | 60 | 'end_of_track' | null;

interface SleepTimerState {
    activeOption: SleepTimerOption;
    remainingSeconds: number;
    setSleepTimer: (option: SleepTimerOption) => void;
}

let interval: ReturnType<typeof setInterval> | null = null;
let trackSubscription: EmitterSubscription | null = null;

const clearTimers = () => {
    if (interval) clearInterval(interval);
    interval = null;
    trackSubscription?.remove();
    trackSubscription = null;
};

const finish = () => {
    clearTimers();
    TrackPlayer.pause().catch(() => undefined);
    usePlayerStore.getState().setIsPlaying(false);
    useSleepTimerStore.setState({ activeOption: null, remainingSeconds: 0 });
};

// Store-backed (not component state): the timer keeps running after the player sheet is closed.
const useSleepTimerStore = create<SleepTimerState>((set, get) => ({
    activeOption: null,
    remainingSeconds: 0,
    setSleepTimer: (option) => {
        clearTimers();
        if (option === null) {
            set({ activeOption: null, remainingSeconds: 0 });
            return;
        }
        if (option === 'end_of_track') {
            set({ activeOption: option, remainingSeconds: 0 });
            trackSubscription = TrackPlayer.addEventListener(Event.PlaybackActiveTrackChanged, () => finish());
            return;
        }
        set({ activeOption: option, remainingSeconds: option * 60 });
        interval = setInterval(() => {
            const next = get().remainingSeconds - 1;
            if (next <= 0) finish();
            else set({ remainingSeconds: next });
        }, 1000);
    },
}));

export const useSleepTimer = () => {
    const activeOption = useSleepTimerStore((s) => s.activeOption);
    const remainingSeconds = useSleepTimerStore((s) => s.remainingSeconds);
    const setSleepTimer = useSleepTimerStore((s) => s.setSleepTimer);
    return { activeOption, remainingSeconds, setSleepTimer };
};
