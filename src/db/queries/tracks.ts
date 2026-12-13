import { UnifiedTrack } from '../../providers/types';
import { getDatabase } from '../database';

interface TrackRow {
    id: string;
    provider_id: string;
    provider_track_id: string;
    title: string;
    artist: string;
    album: string | null;
    duration: number;
    artwork_url: string | null;
    stream_url: string | null;
    language: string | null;
    local_path: string | null;
    is_offline: number;
}

export const rowToUnifiedTrack = (row: TrackRow): UnifiedTrack => ({
    id: row.id,
    providerId: row.provider_id as UnifiedTrack['providerId'],
    providerTrackId: row.provider_track_id,
    title: row.title,
    artist: row.artist,
    album: row.album ?? undefined,
    duration: row.duration,
    artworkUrl: row.artwork_url ?? undefined,
    streamUrl: row.stream_url ?? undefined,
    language: row.language ?? 'unknown',
    localPath: row.local_path ?? undefined,
    isOffline: row.is_offline === 1,
});

export const mapRowToTrack = rowToUnifiedTrack;

export const upsertTrack = async (track: UnifiedTrack): Promise<void> => {
    const db = await getDatabase();
    await db.runAsync(
        `INSERT INTO tracks (
            id, provider_id, provider_track_id, title, artist, album,
            duration, artwork_url, stream_url, language, local_path, is_offline, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
            title = excluded.title,
            artist = excluded.artist,
            album = COALESCE(excluded.album, tracks.album),
            duration = CASE WHEN excluded.duration > 0 THEN excluded.duration ELSE tracks.duration END,
            artwork_url = COALESCE(excluded.artwork_url, tracks.artwork_url),
            stream_url = COALESCE(excluded.stream_url, tracks.stream_url),
            language = CASE WHEN excluded.language != 'unknown' THEN excluded.language ELSE tracks.language END,
            local_path = COALESCE(excluded.local_path, tracks.local_path),
            is_offline = MAX(tracks.is_offline, excluded.is_offline);`,
        [
            track.id,
            track.providerId,
            track.providerTrackId,
            track.title,
            track.artist,
            track.album ?? null,
            Math.max(0, Math.round(track.duration ?? 0)),
            track.artworkUrl ?? null,
            track.streamUrl ?? null,
            track.language ?? 'unknown',
            track.localPath ?? null,
            track.isOffline ? 1 : 0,
            Date.now(),
        ]
    );
};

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

export const getTrackById = async (trackId: string): Promise<UnifiedTrack | null> => {
    const db = await getDatabase();
    const row = await db.getFirstAsync<TrackRow>('SELECT * FROM tracks WHERE id = ?;', [trackId]);
    return row ? rowToUnifiedTrack(row) : null;
};

export const getOfflineTracks = async (): Promise<UnifiedTrack[]> => {
    const db = await getDatabase();
    const rows = await db.getAllAsync<TrackRow>(
        'SELECT * FROM tracks WHERE is_offline = 1 AND local_path IS NOT NULL ORDER BY created_at DESC;'
    );
    return rows.map(rowToUnifiedTrack);
};

export const clearOfflineTrack = async (trackId: string): Promise<void> => {
    const db = await getDatabase();
    await db.runAsync('UPDATE tracks SET local_path = NULL, is_offline = 0 WHERE id = ?;', [trackId]);
};
