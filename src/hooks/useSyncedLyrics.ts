import { useEffect, useMemo, useState } from 'react';
import { fetchLrclibLyrics, SyncedLyricLine } from '../api/lrclib';
import { getYTLyrics, searchYTMusicSongs } from '../api/ytmusic';
import { getDatabase } from '../db/database';
import { upsertTrack } from '../db/queries/tracks';
import { UnifiedTrack } from '../providers/types';

interface LyricsState {
    syncedLines: SyncedLyricLine[];
    plainLyrics: string | null;
    loading: boolean;
}

const getCachedLyrics = async (
    trackId: string
): Promise<{ syncedLines: SyncedLyricLine[]; plainLyrics: string | null } | null> => {
    try {
        const db = await getDatabase();
        const row = await db.getFirstAsync<{
            is_synced: number;
            plain_lyrics: string | null;
            synced_lyrics_json: string | null;
        }>('SELECT is_synced, plain_lyrics, synced_lyrics_json FROM lyrics_cache WHERE track_id = ?;', [
            trackId,
        ]);
        if (!row) return null;
        const syncedLines: SyncedLyricLine[] = row.synced_lyrics_json
            ? JSON.parse(row.synced_lyrics_json)
            : [];
        return { syncedLines, plainLyrics: row.plain_lyrics };
    } catch {
        return null;
    }
};

const saveCachedLyrics = async (
    track: UnifiedTrack,
    syncedLines: SyncedLyricLine[],
    plainLyrics: string | null
) => {
    try {
        await upsertTrack(track);
        const db = await getDatabase();
        await db.runAsync(
            `INSERT OR REPLACE INTO lyrics_cache (track_id, is_synced, plain_lyrics, synced_lyrics_json, fetched_at)
             VALUES (?, ?, ?, ?, ?);`,
            [
                track.id,
                syncedLines.length > 0 ? 1 : 0,
                plainLyrics,
                syncedLines.length > 0 ? JSON.stringify(syncedLines) : null,
                Date.now(),
            ]
        );
    } catch {
        // non-critical cache write
    }
};

const fetchYouTubeFallbackLyrics = async (track: UnifiedTrack): Promise<string | null> => {
    try {
        if (track.providerId === 'ytmusic') {
            return await getYTLyrics(track.providerTrackId);
        }
        const matches = await searchYTMusicSongs(`${track.title} ${track.artist}`, 1);
        if (matches.length === 0) return null;
        return await getYTLyrics(matches[0].videoId);
    } catch {
        return null;
    }
};

export const useSyncedLyrics = (track: UnifiedTrack | null, positionSec: number) => {
    const [state, setState] = useState<LyricsState>({
        syncedLines: [],
        plainLyrics: null,
        loading: false,
    });

    useEffect(() => {
        let active = true;
        if (!track) {
            setState({ syncedLines: [], plainLyrics: null, loading: false });
            return;
        }

        (async () => {
            setState({ syncedLines: [], plainLyrics: null, loading: true });

            const cached = await getCachedLyrics(track.id);
            if (!active) return;
            if (cached && (cached.syncedLines.length > 0 || cached.plainLyrics)) {
                setState({
                    syncedLines: cached.syncedLines,
                    plainLyrics: cached.plainLyrics,
                    loading: false,
                });
                return;
            }

            // 1. Primary: LRCLIB (/api/get with /api/search fallback)
            const lrcResult = await fetchLrclibLyrics(
                track.title,
                track.artist,
                track.album,
                track.duration
            );
            if (!active) return;

            if (lrcResult) {
                setState({
                    syncedLines: lrcResult.syncedLines,
                    plainLyrics: lrcResult.plainLyrics,
                    loading: false,
                });
                void saveCachedLyrics(track, lrcResult.syncedLines, lrcResult.plainLyrics);
                return;
            }

            // 2. Fallback: YouTube Music lyrics
            const ytLyrics = await fetchYouTubeFallbackLyrics(track);
            if (!active) return;

            setState({
                syncedLines: [],
                plainLyrics: ytLyrics,
                loading: false,
            });
            if (ytLyrics) {
                void saveCachedLyrics(track, [], ytLyrics);
            }
        })();

        return () => {
            active = false;
        };
    }, [track?.id]);

    const activeLineIndex = useMemo(() => {
        if (state.syncedLines.length === 0) return -1;
        const posMs = positionSec * 1000 + 150;
        let idx = -1;
        for (let i = 0; i < state.syncedLines.length; i++) {
            if (state.syncedLines[i].timestampMs <= posMs) idx = i;
            else break;
        }
        return idx;
    }, [state.syncedLines, positionSec]);

    return {
        syncedLines: state.syncedLines,
        plainLyrics: state.plainLyrics,
        activeLineIndex,
        loading: state.loading,
    };
};
