import { UnifiedTrack } from '../../providers/types';
import { getDatabase } from '../database';

export const upsertTrack = async (track: UnifiedTrack): Promise<void> => {
    const db = await getDatabase();
    await db.runAsync(
        `INSERT INTO tracks (
            id, provider_id, provider_track_id, title, artist, album,
            duration, artwork_url, stream_url, language, local_path,
            is_offline, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
            title = excluded.title,
            artist = excluded.artist,
            album = excluded.album,
            duration = excluded.duration,
            artwork_url = excluded.artwork_url,
            language = excluded.language,
            local_path = COALESCE(excluded.local_path, tracks.local_path),
            is_offline = MAX(excluded.is_offline, tracks.is_offline);`,
        [
            track.id,
            track.providerId,
            track.providerTrackId,
            track.title,
            track.artist,
            track.album ?? null,
            track.duration,
            track.artworkUrl ?? null,
            '',
            track.language ?? 'unknown',
            track.localPath ?? null,
            track.isOffline ? 1 : 0,
            Date.now(),
        ]
    );
};

export const mapRowToTrack = (row: any): UnifiedTrack => ({
    id: row.id,
    providerId: row.provider_id,
    providerTrackId: row.provider_track_id,
    title: row.title,
    artist: row.artist,
    album: row.album ?? undefined,
    duration: row.duration,
    artworkUrl: row.artwork_url ?? undefined,
    streamUrl: '',
    localPath: row.local_path ?? undefined,
    isOffline: row.is_offline === 1,
    language: row.language ?? undefined,
});

/** Path of a downloaded copy, if the user saved this track for offline playback. */
export const getStoredLocalPath = async (trackId: string): Promise<string | null> => {
    try {
        const db = await getDatabase();
        const row = await db.getFirstAsync<{ local_path: string | null }>(
            'SELECT local_path FROM tracks WHERE id = ? AND is_offline = 1;',
            [trackId]
        );
        return row?.local_path ?? null;
    } catch {
        return null;
    }
};
