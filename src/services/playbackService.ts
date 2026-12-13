import TrackPlayer, { Event } from 'react-native-track-player';
import { fromQueueItem, runQueueTask, toQueueItem } from './playerQueue';
import { logPlayback } from './PlaybackTrackerService';
import { ensureUpNext, handleQueueEnded } from './RadioService';
import { seekTo, skipToNext, skipToPrevious } from './playerControls';
import { invalidateStream, resolveStream } from './StreamResolver';

const TAG = '[atomic-playback]';

const run = (label: string, fn: () => Promise<unknown>) => () => {
    console.log(TAG, label);
    fn().catch((error) => console.warn(TAG, `${label} failed:`, error));
};

const errorRetries = new Map<string, { count: number; at: number }>();

/** Expired/blocked stream URL: fetch a fresh one once, otherwise move on so playback never stalls. */
const recoverFromPlaybackError = async (): Promise<void> => {
    const [item, index] = await Promise.all([
        TrackPlayer.getActiveTrack(),
        TrackPlayer.getActiveTrackIndex(),
    ]);
    if (!item || index === undefined) return;
    const track = fromQueueItem(item);

    const previous = errorRetries.get(track.id);
    const fresh = !previous || Date.now() - previous.at > 5 * 60 * 1000;
    if (fresh) {
        errorRetries.set(track.id, { count: 1, at: Date.now() });
        await invalidateStream(track);
        const stream = await resolveStream(track, { force: true });
        if (stream && stream.url !== item.url) {
            await runQueueTask(async () => {
                await TrackPlayer.add(toQueueItem(track, stream), index + 1);
                await TrackPlayer.remove(index);
                await TrackPlayer.play();
            });
            return;
        }
    }
    await skipToNext();
};

let attached = false;

/**
 * Registers every remote-control (notification / lock screen / headset) and autoplay handler.
 * Idempotent per JS runtime: called from the headless playback service AND from the app itself,
 * so controls work whichever of the two contexts the native service talks to.
 */
export const attachPlaybackHandlers = (): void => {
    if (attached) return;
    attached = true;

    TrackPlayer.addEventListener(Event.RemotePlay, run('RemotePlay', () => TrackPlayer.play()));
    TrackPlayer.addEventListener(Event.RemotePause, run('RemotePause', () => TrackPlayer.pause()));
    TrackPlayer.addEventListener(Event.RemoteNext, run('RemoteNext', skipToNext));
    TrackPlayer.addEventListener(Event.RemotePrevious, run('RemotePrevious', skipToPrevious));
    TrackPlayer.addEventListener(Event.RemoteStop, run('RemoteStop', () => TrackPlayer.reset()));
    TrackPlayer.addEventListener(Event.RemoteSeek, (event) => {
        console.log(TAG, 'RemoteSeek', event.position);
        void seekTo(event.position);
    });

    TrackPlayer.addEventListener(Event.PlaybackActiveTrackChanged, (event) => {
        if (event.lastTrack && event.lastPosition >= 1) {
            void logPlayback(fromQueueItem(event.lastTrack), event.lastPosition);
        }
        if (event.track) {
            ensureUpNext(3).catch((error) => console.warn(TAG, 'autoplay top-up failed:', error));
        }
    });

    TrackPlayer.addEventListener(Event.PlaybackQueueEnded, () => {
        handleQueueEnded().catch((error) => console.warn(TAG, 'queue-ended handling failed:', error));
    });

    TrackPlayer.addEventListener(Event.PlaybackError, (event) => {
        console.warn(TAG, 'PlaybackError', event.code, event.message);
        recoverFromPlaybackError().catch((error) => console.warn(TAG, 'recovery failed:', error));
    });
};

/** Headless service entry point registered in index.js. */
export const playbackService = async (): Promise<void> => {
    attachPlaybackHandlers();
};
