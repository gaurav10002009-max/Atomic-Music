import * as FileSystem from 'expo-file-system';
import { clearOfflineTrack, getStoredLocalPath, upsertTrack } from '../db/queries/tracks';
import { UnifiedTrack } from '../providers/types';
import { resolveStream } from './StreamResolver';

const getOfflineDir = () => `${FileSystem.documentDirectory ?? ''}offline/`;

const ensureOfflineDir = async () => {
    const dir = getOfflineDir();
    const info = await FileSystem.getInfoAsync(dir);
    if (!info.exists) {
        await FileSystem.makeDirectoryAsync(dir, { intermediates: true });
    }
};

export const isTrackDownloaded = async (trackId: string): Promise<boolean> => {
    const uri = await getStoredLocalPath(trackId);
    if (!uri) return false;
    try {
        const info = await FileSystem.getInfoAsync(uri);
        return info.exists;
    } catch {
        return false;
    }
};

/** Saves a copy of the track for offline playback; the resolver prefers it from then on. */
export const downloadTrackOffline = async (track: UnifiedTrack): Promise<string> => {
    const existing = await getStoredLocalPath(track.id);
    if (existing) {
        const info = await FileSystem.getInfoAsync(existing);
        if (info.exists) return existing;
    }

    const stream = await resolveStream(track);
    if (!stream) throw new Error('No stream available for this track');
    if (stream.source === 'offline') return stream.url;

    await ensureOfflineDir();
    const safeId = track.id.replace(/[^a-zA-Z0-9_-]/g, '_');
    const targetUri = `${getOfflineDir()}${safeId}.m4a`;

    const result = await FileSystem.downloadAsync(
        stream.url,
        targetUri,
        stream.userAgent ? { headers: { 'User-Agent': stream.userAgent } } : undefined
    );
    if (result.status < 200 || result.status >= 300) {
        await FileSystem.deleteAsync(targetUri, { idempotent: true });
        throw new Error(`Download failed (HTTP ${result.status})`);
    }

    await upsertTrack({ ...track, localPath: result.uri, isOffline: true });
    return result.uri;
};

export const removeOfflineTrack = async (track: UnifiedTrack): Promise<void> => {
    const uri = track.localPath ?? (await getStoredLocalPath(track.id));
    if (uri) {
        await FileSystem.deleteAsync(uri, { idempotent: true }).catch(() => undefined);
    }
    await clearOfflineTrack(track.id);
};
