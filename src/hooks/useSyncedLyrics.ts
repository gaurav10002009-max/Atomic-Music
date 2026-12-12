import { useEffect, useMemo, useState } from 'react';
import { fetchLyricsFromLrcLib, SyncedLyricLine } from '../api/lrclib';
import { UnifiedTrack } from '../providers/types';

export const useSyncedLyrics = (
    track: UnifiedTrack | null,
    positionSeconds: number
) => {
    const [syncedLines, setSyncedLines] = useState<SyncedLyricLine[]>([]);
    const [plainLyrics, setPlainLyrics] = useState<string | null>(null);
    const [loading, setLoading] = useState(false);

    useEffect(() => {
        let cancelled = false;

        if (!track) {
            setSyncedLines([]);
            setPlainLyrics(null);
            return;
        }

        const load = async () => {
            setLoading(true);
            const result = await fetchLyricsFromLrcLib(
                track.artist,
                track.title,
                track.album,
                track.duration
            );
            if (!cancelled) {
                setSyncedLines(result.syncedLines);
                setPlainLyrics(result.plainLyrics);
                setLoading(false);
            }
        };

        load();
        return () => {
            cancelled = true;
        };
    }, [track?.id]);

    const activeLineIndex = useMemo(() => {
        if (syncedLines.length === 0) return -1;
        const posMs = positionSeconds * 1000;
        let active = -1;
        for (let i = 0; i < syncedLines.length; i++) {
            if (syncedLines[i].timestampMs <= posMs) {
                active = i;
            } else {
                break;
            }
        }
        return active;
    }, [syncedLines, positionSeconds]);

    return {
        syncedLines,
        plainLyrics,
        activeLineIndex,
        loading,
        hasSyncedLyrics: syncedLines.length > 0,
    };
};
