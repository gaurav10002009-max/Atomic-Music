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
            stream_url = excluded.stream_url,
            language = excluded.language,
            local_path = excluded.local_path,
            is_offline = excluded.is_offline;`,
        [
            track.id,
            track.providerId,
            track.providerTrackId,
            track.title,
            track.artist,
            track.album ?? null,
            track.duration,
            track.artworkUrl ?? null,
            track.streamUrl,
            track.language ?? 'unknown',
            track.localPath ?? null,
            track.isOffline ? 1 : 0,
            Date.now(),
        ]
    );
};
