import { recordPlaybackEvent, TimeOfDay } from '../db/queries/history';
import { UnifiedTrack } from '../providers/types';

const getTimeOfDay = (): TimeOfDay => {
    const hour = new Date().getHours();
    if (hour >= 5 && hour < 12) return 'morning';
    if (hour >= 12 && hour < 17) return 'afternoon';
    if (hour >= 17 && hour < 21) return 'evening';
    return 'night';
};

class PlaybackTrackerService {
    private activeTrack: UnifiedTrack | null = null;
    private startedAtMs: number | null = null;

    async onTrackStarted(track: UnifiedTrack): Promise<void> {
        await this.flushCurrentTrack();
        this.activeTrack = track;
        this.startedAtMs = Date.now();
    }

    async flushCurrentTrack(): Promise<void> {
        if (!this.activeTrack || !this.startedAtMs) {
            return;
        }

        const durationListened = (Date.now() - this.startedAtMs) / 1000;
        const trackToLog = this.activeTrack;
        this.activeTrack = null;
        this.startedAtMs = null;

        if (durationListened >= 1) {
            try {
                await recordPlaybackEvent(trackToLog, durationListened, getTimeOfDay());
            } catch (error) {
                console.warn('Failed to log playback event:', error);
            }
        }
    }
}

export const playbackTracker = new PlaybackTrackerService();
