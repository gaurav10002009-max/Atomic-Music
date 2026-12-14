import { UnifiedTrack } from '../../providers/types';
import { getDatabase } from '../database';
import { upsertTrack } from './tracks';

export interface PlaylistRecord {
    id: string;
    title: string;
    description: string | null;
    thumbnail_url: string | null;
    is_ai_generated: number;
    created_at: number;
    updated_at: number;
}

const mapRowToTrack = (row: any): UnifiedTrack => ({
    id: row.id,
    providerId: row.provider_id,
    providerTrackId: row.provider_track_id,
    title: row.title,
    artist: row.artist,
    album: row.album ?? undefined,
    duration: row.duration,
    artworkUrl: row.artwork_url ?? undefined,
    streamUrl: row.stream_url ?? '',
    localPath: row.local_path ?? undefined,
    language: row.language ?? 'unknown',
    isOffline: row.is_offline === 1,
});

export const getPlaylists = async (): Promise<PlaylistRecord[]> => {
    const db = await getDatabase();
    return db.getAllAsync<PlaylistRecord>(
        'SELECT * FROM playlists ORDER BY updated_at DESC;'
    );
};

export const createPlaylist = async (
    title: string,
    description?: string,
    isAiGenerated = false
): Promise<PlaylistRecord> => {
    const db = await getDatabase();
    const now = Date.now();
    const id = `pl_${now}_${Math.random().toString(36).slice(2, 8)}`;

    await db.runAsync(
        `INSERT INTO playlists (id, title, description, thumbnail_url, is_ai_generated, created_at, updated_at)
         VALUES (?, ?, ?, NULL, ?, ?, ?);`,
        [id, title.trim(), description?.trim() ?? null, isAiGenerated ? 1 : 0, now, now]
    );

    return {
        id,
        title: title.trim(),
        description: description?.trim() ?? null,
        thumbnail_url: null,
        is_ai_generated: isAiGenerated ? 1 : 0,
        created_at: now,
        updated_at: now,
    };
};

export const deletePlaylist = async (playlistId: string): Promise<void> => {
    const db = await getDatabase();
    await db.runAsync('DELETE FROM playlists WHERE id = ?;', [playlistId]);
};

export const getPlaylistTracks = async (playlistId: string): Promise<UnifiedTrack[]> => {
    const db = await getDatabase();
    const rows = await db.getAllAsync<any>(
        `SELECT t.* FROM tracks t
         INNER JOIN playlist_tracks pt ON pt.track_id = t.id
         WHERE pt.playlist_id = ?
         ORDER BY pt.position ASC;`,
        [playlistId]
    );
    return rows.map(mapRowToTrack);
};

export const addTrackToPlaylist = async (
    playlistId: string,
    track: UnifiedTrack
): Promise<void> => {
    const db = await getDatabase();
    await upsertTrack(track);

    const posRow = await db.getFirstAsync<{ maxPos: number | null }>(
        'SELECT MAX(position) as maxPos FROM playlist_tracks WHERE playlist_id = ?;',
        [playlistId]
    );
    const nextPos = (posRow?.maxPos ?? -1) + 1;

    await db.runAsync(
        `INSERT OR IGNORE INTO playlist_tracks (playlist_id, track_id, position, added_at)
         VALUES (?, ?, ?, ?);`,
        [playlistId, track.id, nextPos, Date.now()]
    );
    await db.runAsync('UPDATE playlists SET updated_at = ? WHERE id = ?;', [
        Date.now(),
        playlistId,
    ]);
};

export const removeTrackFromPlaylist = async (
    playlistId: string,
    trackId: string
): Promise<void> => {
    const db = await getDatabase();
    await db.runAsync(
        'DELETE FROM playlist_tracks WHERE playlist_id = ? AND track_id = ?;',
        [playlistId, trackId]
    );
    await db.runAsync('UPDATE playlists SET updated_at = ? WHERE id = ?;', [Date.now(), playlistId]);
};

export const isFavorite = async (trackId: string): Promise<boolean> => {
    const db = await getDatabase();
    const row = await db.getFirstAsync<{ track_id: string }>(
        'SELECT track_id FROM favorites WHERE track_id = ?;',
        [trackId]
    );
    return Boolean(row);
};

export const toggleFavorite = async (track: UnifiedTrack): Promise<boolean> => {
    const db = await getDatabase();
    const currentlyFav = await isFavorite(track.id);

    if (currentlyFav) {
        await db.runAsync('DELETE FROM favorites WHERE track_id = ?;', [track.id]);
        return false;
    }

    await upsertTrack(track);
    await db.runAsync(
        'INSERT OR REPLACE INTO favorites (track_id, favorited_at) VALUES (?, ?);',
        [track.id, Date.now()]
    );
    return true;
};

export const getFavorites = async (): Promise<UnifiedTrack[]> => {
    const db = await getDatabase();
    const rows = await db.getAllAsync<any>(
        `SELECT t.* FROM tracks t
         INNER JOIN favorites f ON f.track_id = t.id
         ORDER BY f.favorited_at DESC;`
    );
    return rows.map(mapRowToTrack);
};
