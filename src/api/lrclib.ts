import axios from 'axios';

const LRCLIB_API_URL = 'https://lrclib.net/api/get';

export interface SyncedLyricLine {
    timestampMs: number;
    text: string;
}

export interface LyricsResult {
    isSynced: boolean;
    plainLyrics: string | null;
    syncedLines: SyncedLyricLine[];
}

interface LrcLibResponse {
    id: number;
    trackName: string;
    artistName: string;
    plainLyrics?: string | null;
    syncedLyrics?: string | null;
}

const LRC_LINE_REGEX = /^\[(\d{2}):(\d{2})\.(\d{2,3})\](.*)$/;

export const parseLrc = (lrcText: string): SyncedLyricLine[] => {
    const lines: SyncedLyricLine[] = [];
    for (const rawLine of lrcText.split('\n')) {
        const match = rawLine.trim().match(LRC_LINE_REGEX);
        if (!match) continue;

        const minutes = parseInt(match[1], 10);
        const seconds = parseInt(match[2], 10);
        const fraction = match[3].padEnd(3, '0');
        const millis = parseInt(fraction, 10);
        const text = match[4].trim();

        if (text.length > 0) {
            lines.push({
                timestampMs: minutes * 60 * 1000 + seconds * 1000 + millis,
                text,
            });
        }
    }
    return lines.sort((a, b) => a.timestampMs - b.timestampMs);
};

export const fetchLyricsFromLrcLib = async (
    artist: string,
    title: string,
    album?: string,
    durationSeconds?: number
): Promise<LyricsResult> => {
    try {
        const response = await axios.get<LrcLibResponse>(LRCLIB_API_URL, {
            params: {
                artist_name: artist,
                track_name: title,
                album_name: album || undefined,
                duration: durationSeconds ? Math.round(durationSeconds) : undefined,
            },
            timeout: 8000,
        });

        const data = response.data;
        const syncedLines = data.syncedLyrics ? parseLrc(data.syncedLyrics) : [];

        return {
            isSynced: syncedLines.length > 0,
            plainLyrics: data.plainLyrics ?? null,
            syncedLines,
        };
    } catch (error) {
        console.warn('LRCLIB fetch failed:', error);
        return {
            isSynced: false,
            plainLyrics: null,
            syncedLines: [],
        };
    }
};
