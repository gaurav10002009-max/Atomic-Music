import { create } from 'zustand';
import { UnifiedTrack } from '../providers/types';

export type RepeatMode = 'off' | 'track' | 'queue';

interface PlayerState {
    currentTrack: UnifiedTrack | null;
    queue: UnifiedTrack[];
    isPlaying: boolean;
    shuffle: boolean;
    repeatMode: RepeatMode;
    setCurrentTrack: (track: UnifiedTrack | null) => void;
    setQueue: (tracks: UnifiedTrack[]) => void;
    addToQueue: (track: UnifiedTrack) => void;
    removeFromQueue: (trackId: string) => void;
    setIsPlaying: (playing: boolean) => void;
    toggleShuffle: () => void;
    cycleRepeatMode: () => void;
}

const REPEAT_ORDER: RepeatMode[] = ['off', 'queue', 'track'];

export const usePlayerStore = create<PlayerState>((set) => ({
    currentTrack: null,
    queue: [],
    isPlaying: false,
    shuffle: false,
    repeatMode: 'off',

    setCurrentTrack: (track) => set({ currentTrack: track }),
    setQueue: (tracks) => set({ queue: tracks }),
    addToQueue: (track) =>
        set((state) => {
            if (state.queue.some((t) => t.id === track.id)) {
                return state;
            }
            return { queue: [...state.queue, track] };
        }),
    removeFromQueue: (trackId) =>
        set((state) => ({
            queue: state.queue.filter((t) => t.id !== trackId),
        })),
    setIsPlaying: (playing) => set({ isPlaying: playing }),
    toggleShuffle: () => set((state) => ({ shuffle: !state.shuffle })),
    cycleRepeatMode: () =>
        set((state) => {
            const nextIndex = (REPEAT_ORDER.indexOf(state.repeatMode) + 1) % REPEAT_ORDER.length;
            return { repeatMode: REPEAT_ORDER[nextIndex] };
        }),
}));
