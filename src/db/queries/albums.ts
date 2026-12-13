import { UnifiedTrack } from '../../providers/types';
import { getDatabase } from '../database';
import { rowToUnifiedTrack, upsertTrack } from './tracks';

export interface SavedAlbumRecord {
    id: string;
    providerId: 'saavn' | 'ytmusic';
    providerAlbumId: string;
    title: string;
    artist: string;
    artworkUrl?: string;
    year?: string;
    savedAt: number;
}

export const saveAlbum = async (
    album: Omit<SavedAlbumRecord, 'savedAt'>,
    tracks: UnifiedTrack[] = []
): Promise<void> => {
    const db = await getDatabase();
    await db.runAsync(
        `INSERT OR REPLACE INTO saved_albums (
            id, provider_id, provider_album_id, title, artist, artwork_url, year, saved_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?);`,
        [
            album.id,
            album.providerId,
            album.providerAlbumId,
            album.title,
            album.artist,
            album.artworkUrl ?? null,
            album.year ?? null,
            Date.now(),
        ]
    );

    if (tracks.length > 0) {
        await db.runAsync('DELETE FROM saved_album_tracks WHERE album_id = ?;', [album.id]);
        for (let i = 0; i < tracks.length; i++) {
            await upsertTrack(tracks[i]);
            await db.runAsync(
                'INSERT OR REPLACE INTO saved_album_tracks (album_id, track_id, position) VALUES (?, ?, ?);',
                [album.id, tracks[i].id, i]
            );
        }
    }
};

export const unsaveAlbum = async (albumId: string): Promise<void> => {
    const db = await getDatabase();
    await db.runAsync('DELETE FROM saved_albums WHERE id = ?;', [albumId]);
};

export const isAlbumSaved = async (albumId: string): Promise<boolean> => {
    try {
        const db = await getDatabase();
        const row = await db.getFirstAsync<{ id: string }>(
            'SELECT id FROM saved_albums WHERE id = ?;',
            [albumId]
        );
        return row !== null;
    } catch {
        return false;
    }
};

export const getSavedAlbums = async (): Promise<SavedAlbumRecord[]> => {
    try {
        const db = await getDatabase();
        const rows = await db.getAllAsync<{
            id: string;
            provider_id: string;
            provider_album_id: string;
            title: string;
            artist: string;
            artwork_url: string | null;
            year: string | null;
            saved_at: number;
        }>('SELECT * FROM saved_albums ORDER BY saved_at DESC;');
        return rows.map((r) => ({
            id: r.id,
            providerId: (r.provider_id === 'ytmusic' ? 'ytmusic' : 'saavn') as 'saavn' | 'ytmusic',
            providerAlbumId: r.provider_album_id,
            title: r.title,
            artist: r.artist,
            artworkUrl: r.artwork_url ?? undefined,
            year: r.year ?? undefined,
            savedAt: r.saved_at,
        }));
    } catch {
        return [];
    }
};

export const getSavedAlbumTracks = async (albumId: string): Promise<UnifiedTrack[]> => {
    try {
        const db = await getDatabase();
        const rows = await db.getAllAsync<any>(
            `SELECT t.* FROM tracks t
             INNER JOIN saved_album_tracks sat ON sat.track_id = t.id
             WHERE sat.album_id = ?
             ORDER BY sat.position ASC;`,
            [albumId]
        );
        return rows.map(rowToUnifiedTrack);
    } catch {
        return [];
    }
};
