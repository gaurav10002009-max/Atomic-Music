import { recordPlaybackEvent, TimeOfDay } from '../db/queries/history';
import { UnifiedTrack } from '../providers/types';

export const getTimeOfDay = (date = new Date()): TimeOfDay => {
    const hour = date.getHours();
    if (hour >= 5 && hour < 12) return 'morning';
    if (hour >= 12 && hour < 17) return 'afternoon';
    if (hour >= 17 && hour < 21) return 'evening';
    return 'night';
};

/** Records how long a finished/skipped track was actually played. Feeds Smart Mixes. */
export const logPlayback = async (track: UnifiedTrack, listenedSeconds: number): Promise<void> => {
    if (listenedSeconds < 1) return;
    try {
        await recordPlaybackEvent(track, listenedSeconds, getTimeOfDay());
    } catch (error) {
        console.warn('Failed to log playback event:', error);
    }
};
