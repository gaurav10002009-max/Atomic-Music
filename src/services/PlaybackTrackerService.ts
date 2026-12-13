import TrackPlayer, { Event, State } from 'react-native-track-player';
import { getDatabase } from '../db/database';
import { recordPlaybackEvent, TimeOfDay } from '../db/queries/history';
import { UnifiedTrack } from '../providers/types';
import { usePlayerStore } from '../store/playerStore';

/** Anything shorter than this (and not finished) counts as an early skip. */
export const EARLY_SKIP_SECONDS = 30;
/** Fraction of the track that has to be heard (or reached) to count as a completion. */
const COMPLETION_RATIO = 0.85;

export const getTimeOfDay = (date = new Date()): TimeOfDay => {
    const hour = date.getHours();
    if (hour >= 5 && hour < 12) return 'morning';
    if (hour >= 12 && hour < 17) return 'afternoon';
    if (hour >= 17 && hour < 21) return 'evening';
    return 'night';
};

let columnsReady: Promise<void> | null = null;

/** Adds the `completed` column to playback_history once (no-op if it already exists). */
export const ensureHistoryColumns = (): Promise<void> => {
    if (!columnsReady) {
        columnsReady = (async () => {
            try {
                const db = await getDatabase();
                await db.execAsync('ALTER TABLE playback_history ADD COLUMN completed INTEGER NOT NULL DEFAULT 0;');
            } catch {
                // column already exists
            }
        })();
    }
    return columnsReady;
};

export interface PlaybackOutcome {
    completed: boolean;
    skippedEarly: boolean;
}

let lastLogged: { id: string; at: number } | null = null;

/**
 * Records how long a track was actually listened to, whether it finished and whether it was skipped early.
 * Feeds the taste engine (SmartMixService / HomeFeedService).
 */
export const logPlayback = async (
    track: UnifiedTrack,
    listenedSeconds: number,
    outcome?: PlaybackOutcome
): Promise<void> => {
    if (listenedSeconds < 1) return;
    const now = Date.now();
    if (lastLogged && lastLogged.id === track.id && now - lastLogged.at < 1500) return; // de-dupe double events
    lastLogged = { id: track.id, at: now };

    const completed = outcome?.completed ?? false;
    const skippedEarly = outcome?.skippedEarly ?? (!completed && listenedSeconds < EARLY_SKIP_SECONDS);
    try {
        await ensureHistoryColumns();
        await recordPlaybackEvent(track, listenedSeconds, getTimeOfDay());
        const db = await getDatabase();
        await db.runAsync(
            `UPDATE playback_history SET was_skipped_early = ?, completed = ?
             WHERE rowid = (SELECT MAX(rowid) FROM playback_history WHERE track_id = ?);`,
            [skippedEarly ? 1 : 0, completed ? 1 : 0, track.id]
        );
    } catch (error) {
        console.warn('Failed to log playback event:', error);
    }
};

interface Session {
    track: UnifiedTrack;
    listenedMs: number;
    playingSince: number | null;
}

let session: Session | null = null;
let started = false;

const bank = (s: Session) => {
    if (s.playingSince !== null) {
        s.listenedMs += Date.now() - s.playingSince;
        s.playingSince = null;
    }
};

const lookupTrack = (id: string | undefined): UnifiedTrack | null => {
    if (!id) return null;
    const store = usePlayerStore.getState();
    if (store.currentTrack?.id === id) return store.currentTrack;
    return store.queue.find((t) => t.id === id) ?? null;
};

const finalize = (s: Session | null, lastPositionSec?: number, queueEnded = false) => {
    if (!s) return;
    bank(s);
    const listened = s.listenedMs / 1000;
    const duration = s.track.duration > 0 ? s.track.duration : 0;
    const reachedEnd = duration > 0 && (lastPositionSec ?? 0) >= duration * 0.92;
    const completed = queueEnded || reachedEnd || (duration > 0 && listened >= duration * COMPLETION_RATIO);
    void logPlayback(s.track, listened, {
        completed,
        skippedEarly: !completed && listened < EARLY_SKIP_SECONDS,
    });
};

/** Hooks TrackPlayer events (play / pause / track change / queue end). Safe to call more than once. */
export const startPlaybackTracking = (): void => {
    if (started) return;
    started = true;
    void ensureHistoryColumns();

    TrackPlayer.addEventListener(Event.PlaybackState, (event) => {
        if (!session) return;
        if (event.state === State.Playing) {
            if (session.playingSince === null) session.playingSince = Date.now();
        } else {
            bank(session);
        }
    });

    TrackPlayer.addEventListener(Event.PlaybackActiveTrackChanged, async (event) => {
        finalize(session, event.lastPosition);
        session = null;
        const track = lookupTrack(event.track?.id as string | undefined);
        if (!track) return;
        const fresh: Session = { track, listenedMs: 0, playingSince: null };
        session = fresh;
        try {
            const { state } = await TrackPlayer.getPlaybackState();
            if (session === fresh && state === State.Playing && fresh.playingSince === null) {
                fresh.playingSince = Date.now();
            }
        } catch {
            // state not available yet; the PlaybackState event will start the clock
        }
    });

    TrackPlayer.addEventListener(Event.PlaybackQueueEnded, () => {
        finalize(session, undefined, true);
        session = null;
    });
};
