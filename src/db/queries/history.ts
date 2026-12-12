import { UnifiedTrack } from '../../providers/types';
import { getDatabase } from '../database';
import { upsertTrack } from './tracks';

export type TimeOfDay = 'morning' | 'afternoon' | 'evening' | 'night';

export interface HistoryEntry {
    id: number;
    track_id: string;
    played_at: number;
    duration_listened: number;
    completed: number;
    was_skipped_early: number;
    time_of_day: TimeOfDay;
}

export const recordPlaybackEvent = async (
    track: UnifiedTrack,
    durationListenedSeconds: number,
    timeOfDay: TimeOfDay
): Promise<void> => {
    const db = await getDatabase();
    await upsertTrack(track);

    const listened = Math.max(0, Math.round(durationListenedSeconds));
    const completed = track.duration > 0 && listened >= track.duration * 0.8 ? 1 : 0;
    const wasSkippedEarly = listened < 15 && completed === 0 ? 1 : 0;

    await db.runAsync(
        `INSERT INTO playback_history (
            track_id, played_at, duration_listened, completed, was_skipped_early, time_of_day
        ) VALUES (?, ?, ?, ?, ?, ?);`,
        [track.id, Date.now(), listened, completed, wasSkippedEarly, timeOfDay]
    );
};

export const getPlayCount = async (trackId: string): Promise<number> => {
    const db = await getDatabase();
    const row = await db.getFirstAsync<{ count: number }>(
        'SELECT COUNT(*) as count FROM playback_history WHERE track_id = ?;',
        [trackId]
    );
    return row?.count ?? 0;
};

export const getListeningHistory = async (limit = 50): Promise<HistoryEntry[]> => {
    const db = await getDatabase();
    return db.getAllAsync<HistoryEntry>(
        'SELECT * FROM playback_history ORDER BY played_at DESC LIMIT ?;',
        [limit]
    );
};
