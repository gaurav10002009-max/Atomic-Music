import { create } from 'zustand';
import { UnifiedTrack } from '../providers/types';

export type RepeatMode = 'off' | 'track' | 'queue';

interface PlayerState {
    currentTrack: UnifiedTrack | null;
    queue: UnifiedTrack[];
    queueIndex: number;
    isPlaying: boolean;
    repeatMode: RepeatMode;
    playerExpanded: boolean;
    setCurrentTrack: (track: UnifiedTrack | null) => void;
    setQueueState: (queue: UnifiedTrack[], index: number, current: UnifiedTrack | null) => void;
    setIsPlaying: (playing: boolean) => void;
    cycleRepeatMode: () => void;
    setPlayerExpanded: (expanded: boolean) => void;
}

export const usePlayerStore = create<PlayerState>((set) => ({
    currentTrack: null,
    queue: [],
    queueIndex: -1,
    isPlaying: false,
    repeatMode: 'off',
    playerExpanded: false,

    setCurrentTrack: (track) => set({ currentTrack: track }),

    setQueueState: (queue, index, current) =>
        set((state) => ({
            queue,
            queueIndex: index,
            // keep the same object when the track didn't change, so subscribers don't re-render
            currentTrack: state.currentTrack?.id === current?.id ? state.currentTrack : current,
        })),

    setIsPlaying: (playing) => set((state) => (state.isPlaying === playing ? state : { isPlaying: playing })),

    cycleRepeatMode: () =>
        set((state) => ({
            repeatMode:
                state.repeatMode === 'off' ? 'queue' : state.repeatMode === 'queue' ? 'track' : 'off',
        })),

    setPlayerExpanded: (expanded) => set({ playerExpanded: expanded }),
}));
