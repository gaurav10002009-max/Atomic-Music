import * as FileSystem from 'expo-file-system';
import { getDatabase } from '../db/database';
import { upsertTrack } from '../db/queries/tracks';
import { UnifiedTrack } from '../providers/types';

const getOfflineDir = () => `${FileSystem.documentDirectory ?? ''}offline/`;

const ensureOfflineDir = async () => {
    const dir = getOfflineDir();
    const info = await FileSystem.getInfoAsync(dir);
    if (!info.exists) {
        await FileSystem.makeDirectoryAsync(dir, { intermediates: true });
    }
};

export const downloadTrackOffline = async (
    track: UnifiedTrack
): Promise<string> => {
    if (track.localPath) {
        return track.localPath;
    }

    await ensureOfflineDir();
    const safeId = track.id.replace(/[^a-zA-Z0-9_-]/g, '_');
    const targetUri = `${getOfflineDir()}${safeId}.mp3`;

    const result = await FileSystem.downloadAsync(track.streamUrl, targetUri);
    await upsertTrack({
        ...track,
        localPath: result.uri,
        isOffline: true,
    });

    return result.uri;
};

export const getOfflineCacheStats = async (): Promise<{
    fileCount: number;
    totalBytes: number;
}> => {
    await ensureOfflineDir();
    const dir = getOfflineDir();
    const files = await FileSystem.readDirectoryAsync(dir);
    let totalBytes = 0;

    for (const file of files) {
        const info = await FileSystem.getInfoAsync(`${dir}${file}`);
        if (info.exists && 'size' in info && typeof info.size === 'number') {
            totalBytes += info.size;
        }
    }

    return { fileCount: files.length, totalBytes };
};

export const clearOfflineCache = async (): Promise<void> => {
    const dir = getOfflineDir();
    const info = await FileSystem.getInfoAsync(dir);
    if (info.exists) {
        await FileSystem.deleteAsync(dir, { idempotent: true });
    }
    const db = await getDatabase();
    await db.runAsync(
        "UPDATE tracks SET local_path = NULL, is_offline = 0 WHERE provider_id != 'local';"
    );
};
