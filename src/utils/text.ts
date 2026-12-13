const ENTITIES: Record<string, string> = {
    '&amp;': '&',
    '&quot;': '"',
    '&#039;': "'",
    '&#39;': "'",
    '&apos;': "'",
    '&lt;': '<',
    '&gt;': '>',
    '&nbsp;': ' ',
};

export const decodeEntities = (value?: string | null): string => {
    if (!value) return '';
    return value
        .replace(/&(?:amp|quot|apos|lt|gt|nbsp|#0?39);/g, (m) => ENTITIES[m] ?? m)
        .replace(/&#(\d+);/g, (_m, code: string) => String.fromCharCode(Number(code)));
};

/** Lowercase title without "(feat. X)", "(From "Movie")", "[Remastered]" noise. */
export const normalizeTitle = (title: string): string =>
    decodeEntities(title)
        .toLowerCase()
        .replace(/\(.*?\)|\[.*?\]/g, ' ')
        .replace(/\b(?:feat|ft)\.?\s.*$/i, ' ')
        .replace(/[\u2010-\u2015\u2018-\u201f]/g, ' ')
        .replace(/[^a-z0-9\u00c0-\uffff\s]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();

export const artistNames = (artist: string): string[] =>
    decodeEntities(artist)
        .toLowerCase()
        .split(/\s*(?:,|&|\/|;|\band\b|\bfeat\.?\b|\bft\.?\b|\bx\b)\s*/)
        .map((n) => n.trim())
        .filter((n) => n.length > 0);

export const primaryArtist = (artist: string): string => artistNames(artist)[0] ?? artist;

export const artistsOverlap = (a: string, b: string): boolean => {
    const left = artistNames(a);
    const right = artistNames(b);
    return left.some((l) =>
        right.some((r) => l === r || (l.length >= 3 && r.length >= 3 && (l.includes(r) || r.includes(l))))
    );
};

export interface ComparableTrack {
    title: string;
    artist: string;
    duration: number;
}

/** Same recording on different providers (or duplicate versions in one list). */
export const sameSong = (a: ComparableTrack, b: ComparableTrack): boolean => {
    if (normalizeTitle(a.title) !== normalizeTitle(b.title)) return false;
    if (artistsOverlap(a.artist, b.artist)) return true;
    return a.duration > 0 && b.duration > 0 && Math.abs(a.duration - b.duration) <= 3;
};

/** Score how well `candidate` matches `target` (used to map YouTube tracks onto JioSaavn). */
export const matchScore = (target: ComparableTrack, candidate: ComparableTrack): number => {
    const t = normalizeTitle(target.title);
    const c = normalizeTitle(candidate.title);
    let score = 0;
    if (t === c) score += 3;
    else if (t.length > 2 && c.length > 2 && (t.includes(c) || c.includes(t))) score += 1.5;
    else return 0;
    if (artistsOverlap(target.artist, candidate.artist)) score += 1.5;
    if (target.duration > 0 && candidate.duration > 0) {
        const diff = Math.abs(target.duration - candidate.duration);
        if (diff <= 3) score += 1;
        else if (diff <= 8) score += 0.5;
        else if (diff > 25) score -= 1;
    }
    return score;
};

/** Request a different size of the same cover art (JioSaavn and Google image hosts). */
export const resizeArtwork = (url: string | undefined, size = 500): string | undefined => {
    if (!url) return undefined;
    if (/\d+x\d+\.(?:jpg|jpeg|png|webp)(?:\?.*)?$/i.test(url)) {
        return url.replace(/\d+x\d+(\.(?:jpg|jpeg|png|webp))/i, `${size}x${size}$1`);
    }
    if (/=w\d+-h\d+/.test(url)) {
        return url.replace(/=w\d+-h\d+/, `=w${size}-h${size}`);
    }
    if (/=s\d+/.test(url)) {
        return url.replace(/=s\d+/, `=s${size}`);
    }
    return url;
};

export const formatTime = (seconds: number): string => {
    if (!seconds || seconds < 0 || !Number.isFinite(seconds)) return '0:00';
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
};
