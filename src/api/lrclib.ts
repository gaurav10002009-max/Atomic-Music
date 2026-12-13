import axios from 'axios';

export interface SyncedLyricLine {
    timestampMs: number;
    text: string;
}

export interface LyricsResult {
    syncedLines: SyncedLyricLine[];
    plainLyrics: string | null;
    source: 'lrclib' | 'ytmusic';
}

const http = axios.create({
    baseURL: 'https://lrclib.net/api',
    timeout: 7000,
    headers: {
        'User-Agent': 'AtomicMusic/1.0.0 (https://github.com/atomic-music)',
        Accept: 'application/json',
    },
});

const cleanText = (input: string): string =>
    input
        .replace(/\((?:feat\.?|ft\.?|with|from|official|audio|video|lyrics|remastered|version)[^)]*\)/gi, '')
        .replace(/\[(?:official|audio|video|lyrics|hd|4k)[^\]]*\]/gi, '')
        .replace(/\s-\s.*$/g, '')
        .replace(/\|.*$/g, '')
        .replace(/\s+/g, ' ')
        .trim();

const LRC_TAG_RE = /\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\]/g;

export const parseLrc = (lrc: string): SyncedLyricLine[] => {
    const lines: SyncedLyricLine[] = [];
    for (const rawLine of lrc.split(/\r?\n/)) {
        const timestamps: number[] = [];
        let match: RegExpExecArray | null;
        LRC_TAG_RE.lastIndex = 0;
        while ((match = LRC_TAG_RE.exec(rawLine)) !== null) {
            const mins = Number(match[1]);
            const secs = Number(match[2]);
            const fracRaw = match[3] ?? '0';
            const ms =
                fracRaw.length === 1
                    ? Number(fracRaw) * 100
                    : fracRaw.length === 2
                    ? Number(fracRaw) * 10
                    : Number(fracRaw.slice(0, 3));
            timestamps.push(mins * 60000 + secs * 1000 + ms);
        }
        const text = rawLine.replace(LRC_TAG_RE, '').trim();
        if (timestamps.length === 0 || !text) continue;
        for (const timestampMs of timestamps) {
            lines.push({ timestampMs, text });
        }
    }
    return lines.sort((a, b) => a.timestampMs - b.timestampMs);
};

interface LrclibRecord {
    syncedLyrics?: string | null;
    plainLyrics?: string | null;
    duration?: number;
    instrumental?: boolean;
}

const toResult = (record: LrclibRecord | null | undefined): LyricsResult | null => {
    if (!record) return null;
    const syncedLines = record.syncedLyrics ? parseLrc(record.syncedLyrics) : [];
    const plainLyrics = record.plainLyrics?.trim() || null;
    if (syncedLines.length === 0 && !plainLyrics) return null;
    return { syncedLines, plainLyrics, source: 'lrclib' };
};

export const fetchLrclibLyrics = async (
    title: string,
    artist: string,
    album?: string,
    durationSec?: number
): Promise<LyricsResult | null> => {
    const cleanTitle = cleanText(title) || title.trim();
    const primaryArtist = cleanText(artist.split(',')[0] ?? artist) || artist.trim();

    // 1. Primary exact lookup: /api/get
    try {
        const params: Record<string, string | number> = {
            track_name: cleanTitle,
            artist_name: primaryArtist,
        };
        if (album && album.trim()) params.album_name = cleanText(album) || album.trim();
        if (durationSec && durationSec > 0) params.duration = Math.round(durationSec);

        const res = await http.get<LrclibRecord>('/get', { params });
        const exact = toResult(res.data);
        if (exact) return exact;
    } catch {
        // 404 or network hiccup -> fall through to /api/search
    }

    // 2. Fallback search: /api/search (track_name + artist_name)
    try {
        const res = await http.get<LrclibRecord[]>('/search', {
            params: { track_name: cleanTitle, artist_name: primaryArtist },
        });
        const candidates = Array.isArray(res.data) ? res.data : [];
        const best = pickBestMatch(candidates, durationSec);
        if (best) return best;
    } catch {
        // try generic q search next
    }

    // 3. Broad search: /api/search?q=...
    try {
        const res = await http.get<LrclibRecord[]>('/search', {
            params: { q: `${cleanTitle} ${primaryArtist}`.trim() },
        });
        const candidates = Array.isArray(res.data) ? res.data : [];
        return pickBestMatch(candidates, durationSec);
    } catch {
        return null;
    }
};

const pickBestMatch = (candidates: LrclibRecord[], durationSec?: number): LyricsResult | null => {
    if (candidates.length === 0) return null;
    const sorted = [...candidates].sort((a, b) => {
        const aSynced = a.syncedLyrics ? 1 : 0;
        const bSynced = b.syncedLyrics ? 1 : 0;
        if (aSynced !== bSynced) return bSynced - aSynced;
        if (durationSec && durationSec > 0) {
            const aDiff = Math.abs((a.duration ?? durationSec) - durationSec);
            const bDiff = Math.abs((b.duration ?? durationSec) - durationSec);
            return aDiff - bDiff;
        }
        return 0;
    });
    for (const item of sorted) {
        const parsed = toResult(item);
        if (parsed) return parsed;
    }
    return null;
};
