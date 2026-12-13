import axios from 'axios';
import { decodeEntities } from '../utils/text';

const BASE = 'https://music.youtube.com/youtubei/v1';
const API_KEY = 'AIzaSyC9XL3ZjWddXya6X74dJoCTL-WEYFDNX30';
const SONGS_FILTER = 'EgWKAQIIAWoMEA4QChADEAQQCRAF';

export interface YTTrack {
    videoId: string;
    title: string;
    artist: string;
    album?: string;
    durationSec: number;
    thumbnail?: string;
}

export interface YTAlbum {
    browseId: string;
    title: string;
    artist: string;
    year?: string;
    thumbnail?: string;
}

let visitorData: string | undefined;

const clientVersion = (): string => {
    const d = new Date(Date.now() - 2 * 86400000);
    const pad = (n: number) => String(n).padStart(2, '0');
    return `1.${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}.01.00`;
};

const http = axios.create({
    timeout: 8000,
    headers: {
        'Content-Type': 'application/json',
        Origin: 'https://music.youtube.com',
        Referer: 'https://music.youtube.com/',
        'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:128.0) Gecko/20100101 Firefox/128.0',
    },
});

const post = async (endpoint: string, body: Record<string, unknown>): Promise<any> => {
    const client: Record<string, unknown> = {
        clientName: 'WEB_REMIX',
        clientVersion: clientVersion(),
        hl: 'en',
        gl: 'IN',
    };
    if (visitorData) client.visitorData = visitorData;
    const res = await http.post(
        `${BASE}/${endpoint}`,
        { context: { client, user: {} }, ...body },
        { params: { prettyPrint: 'false', key: API_KEY } }
    );
    const vd = res.data?.responseContext?.visitorData;
    if (typeof vd === 'string') visitorData = vd;
    return res.data;
};

/** Depth-first search for every value stored under `key` (renderer paths change often). */
const collect = (node: unknown, key: string, out: any[] = [], depth = 0): any[] => {
    if (!node || typeof node !== 'object' || depth > 40) return out;
    if (Array.isArray(node)) {
        for (const child of node) collect(child, key, out, depth + 1);
        return out;
    }
    const obj = node as Record<string, unknown>;
    for (const k of Object.keys(obj)) {
        if (k === key) out.push(obj[k]);
        else collect(obj[k], key, out, depth + 1);
    }
    return out;
};

interface RunGroup {
    text: string;
    browseId?: string;
}

const splitGroups = (runs: any[] | undefined): RunGroup[] => {
    const groups: RunGroup[] = [];
    let text = '';
    let browseId: string | undefined;
    const flush = () => {
        const trimmed = text.trim();
        if (trimmed) groups.push({ text: trimmed, browseId });
        text = '';
        browseId = undefined;
    };
    for (const run of runs ?? []) {
        const t: string = run?.text ?? '';
        if (t.trim() === '\u2022') {
            flush();
            continue;
        }
        text += t;
        const id = run?.navigationEndpoint?.browseEndpoint?.browseId;
        if (id && !browseId) browseId = id;
    }
    flush();
    return groups;
};

const DURATION_RE = /^\d{1,2}(?::\d{2}){1,2}$/;

const parseDuration = (text?: string): number => {
    if (!text || !DURATION_RE.test(text)) return 0;
    return text.split(':').map(Number).reduce((acc, part) => acc * 60 + part, 0);
};

const parseSubtitle = (runs: any[] | undefined) => {
    const rest: RunGroup[] = [];
    let durationSec = 0;
    for (const group of splitGroups(runs)) {
        if (DURATION_RE.test(group.text)) {
            durationSec = parseDuration(group.text);
        } else if (
            /^\d{4}$/.test(group.text) ||
            /(?:views?|plays?)$/i.test(group.text) ||
            /^(?:Song|Video)$/i.test(group.text)
        ) {
            continue;
        } else {
            rest.push(group);
        }
    }
    const albumGroup = rest.find((g, i) => i > 0 && g.browseId?.startsWith('MPRE')) ?? rest[1];
    return { artist: rest[0]?.text ?? '', album: albumGroup?.text, durationSec };
};

const lastThumbnail = (thumbnails: any): string | undefined => {
    if (!Array.isArray(thumbnails) || thumbnails.length === 0) return undefined;
    const url = thumbnails[thumbnails.length - 1]?.url;
    return typeof url === 'string' ? url : undefined;
};

const OFFICIAL_TYPES = ['MUSIC_VIDEO_TYPE_ATV', 'MUSIC_VIDEO_TYPE_OMV'];

const parseListItem = (item: any): YTTrack | null => {
    const cols = item?.flexColumns;
    if (!Array.isArray(cols) || cols.length < 2) return null;
    const titleRuns = cols[0]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs;
    const title: string | undefined = titleRuns?.[0]?.text;
    const watch = titleRuns?.[0]?.navigationEndpoint?.watchEndpoint;
    const videoId: string | undefined =
        item?.playlistItemData?.videoId ??
        watch?.videoId ??
        item?.overlay?.musicItemThumbnailOverlayRenderer?.content?.musicPlayButtonRenderer
            ?.playNavigationEndpoint?.watchEndpoint?.videoId;
    if (!title || !videoId) return null;

    const videoType: string | undefined =
        watch?.watchEndpointMusicSupportedConfigs?.watchEndpointMusicConfig?.musicVideoType;
    if (videoType && !OFFICIAL_TYPES.includes(videoType)) return null;

    const sub = parseSubtitle(cols[1]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs);
    const fixed = item?.fixedColumns?.[0]?.musicResponsiveListItemFixedColumnRenderer?.text?.runs?.[0]?.text;
    return {
        videoId,
        title: decodeEntities(title),
        artist: decodeEntities(sub.artist),
        album: sub.album ? decodeEntities(sub.album) : undefined,
        durationSec: sub.durationSec || parseDuration(fixed),
        thumbnail: lastThumbnail(item?.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails),
    };
};

const parseTwoRowTrack = (item: any): YTTrack | null => {
    const titleRuns = item?.title?.runs;
    const title: string | undefined = titleRuns?.[0]?.text;
    const watch =
        item?.navigationEndpoint?.watchEndpoint ??
        item?.thumbnailOverlay?.musicItemThumbnailOverlayRenderer?.content?.musicPlayButtonRenderer
            ?.playNavigationEndpoint?.watchEndpoint;
    const videoId: string | undefined = watch?.videoId;
    if (!title || !videoId) return null;
    const sub = parseSubtitle(item?.subtitle?.runs);
    return {
        videoId,
        title: decodeEntities(title),
        artist: decodeEntities(sub.artist),
        album: sub.album ? decodeEntities(sub.album) : undefined,
        durationSec: sub.durationSec,
        thumbnail: lastThumbnail(item?.thumbnailRenderer?.musicThumbnailRenderer?.thumbnail?.thumbnails),
    };
};

const parseTwoRowAlbum = (item: any): YTAlbum | null => {
    const browseEndpoint = item?.navigationEndpoint?.browseEndpoint;
    const browseId: string | undefined = browseEndpoint?.browseId;
    const title: string | undefined = item?.title?.runs?.[0]?.text;
    if (!browseId || !title) return null;
    const pageType =
        browseEndpoint?.browseEndpointContextSupportedConfigs?.browseEndpointContextMusicConfig?.pageType;
    if (pageType && pageType !== 'MUSIC_PAGE_TYPE_ALBUM' && !browseId.startsWith('MPRE')) {
        return null;
    }
    if (!pageType && !browseId.startsWith('MPRE')) return null;

    const groups = splitGroups(item?.subtitle?.runs);
    const yearGroup = groups.find((g) => /^\d{4}$/.test(g.text));
    const artistGroup = groups.find(
        (g) => !/^\d{4}$/.test(g.text) && !/^(?:Album|EP|Single)$/i.test(g.text)
    );
    return {
        browseId,
        title: decodeEntities(title),
        artist: decodeEntities(artistGroup?.text ?? ''),
        year: yearGroup?.text,
        thumbnail: lastThumbnail(item?.thumbnailRenderer?.musicThumbnailRenderer?.thumbnail?.thumbnails),
    };
};

const parsePanelItem = (item: any): YTTrack | null => {
    const videoId = item?.videoId;
    const title = item?.title?.runs?.[0]?.text;
    if (typeof videoId !== 'string' || !title) return null;
    const sub = parseSubtitle(item?.longBylineText?.runs);
    return {
        videoId,
        title: decodeEntities(title),
        artist: decodeEntities(sub.artist),
        album: sub.album ? decodeEntities(sub.album) : undefined,
        durationSec: parseDuration(item?.lengthText?.runs?.[0]?.text),
        thumbnail: lastThumbnail(item?.thumbnail?.thumbnails),
    };
};

const unique = (tracks: (YTTrack | null)[]): YTTrack[] => {
    const seen = new Set<string>();
    const out: YTTrack[] = [];
    for (const t of tracks) {
        if (t && !seen.has(t.videoId)) {
            seen.add(t.videoId);
            out.push(t);
        }
    }
    return out;
};

export const searchYTMusicSongs = async (query: string, limit = 20): Promise<YTTrack[]> => {
    const data = await post('search', { query, params: SONGS_FILTER });
    return unique(collect(data, 'musicResponsiveListItemRenderer').map(parseListItem)).slice(0, limit);
};

export const getYTSearchSuggestions = async (query: string): Promise<string[]> => {
    const trimmed = query.trim();
    if (!trimmed) return [];
    try {
        const data = await post('music/get_search_suggestions', { input: trimmed });
        const renderers = [
            ...collect(data, 'searchSuggestionRenderer'),
            ...collect(data, 'historySuggestionRenderer'),
        ];
        const out: string[] = [];
        const seen = new Set<string>();
        for (const r of renderers) {
            const text = (r?.suggestion?.runs ?? [])
                .map((run: any) => run?.text ?? '')
                .join('')
                .trim();
            if (text && !seen.has(text.toLowerCase())) {
                seen.add(text.toLowerCase());
                out.push(decodeEntities(text));
            }
        }
        return out.slice(0, 8);
    } catch {
        return [];
    }
};

/** YouTube Music "Up Next" radio for a video. */
export const getYTRadio = async (videoId: string, limit = 25): Promise<YTTrack[]> => {
    const data = await post('next', {
        videoId,
        playlistId: `RDAMVM${videoId}`,
        params: 'wAEB',
        isAudioOnly: true,
        tunerSettingValue: 'AUTOMIX_SETTING_NORMAL',
    });
    return unique(collect(data, 'playlistPanelVideoRenderer').map(parsePanelItem))
        .filter((t) => t.videoId !== videoId)
        .slice(0, limit);
};

export const getYTCharts = async (limit = 25): Promise<YTTrack[]> => {
    const data = await post('browse', { browseId: 'FEmusic_charts' });
    return unique(collect(data, 'musicResponsiveListItemRenderer').map(parseListItem)).slice(0, limit);
};

export const getYTHomeBrowse = async (): Promise<{
    tracks: YTTrack[];
    albums: YTAlbum[];
}> => {
    const data = await post('browse', { browseId: 'FEmusic_home' });
    const twoRow = collect(data, 'musicTwoRowItemRenderer');
    const listItems = collect(data, 'musicResponsiveListItemRenderer');
    const tracks = unique([
        ...listItems.map(parseListItem),
        ...twoRow.map(parseTwoRowTrack),
    ]).slice(0, 30);

    const albumSeen = new Set<string>();
    const albums: YTAlbum[] = [];
    for (const item of twoRow) {
        const album = parseTwoRowAlbum(item);
        if (album && !albumSeen.has(album.browseId)) {
            albumSeen.add(album.browseId);
            albums.push(album);
        }
    }
    return { tracks, albums: albums.slice(0, 20) };
};

export const getYTAlbumTracks = async (
    browseId: string
): Promise<{
    title: string;
    artist: string;
    year?: string;
    thumbnail?: string;
    tracks: YTTrack[];
}> => {
    const data = await post('browse', { browseId });
    const header =
        collect(data, 'musicResponsiveHeaderRenderer')[0] ??
        collect(data, 'musicDetailHeaderRenderer')[0];
    const title = decodeEntities(header?.title?.runs?.[0]?.text ?? 'Album');
    const subtitleGroups = splitGroups(header?.subtitle?.runs ?? header?.straplineTextOne?.runs);
    const artist = decodeEntities(subtitleGroups[0]?.text ?? '');
    const year = subtitleGroups.find((g) => /^\d{4}$/.test(g.text))?.text;
    const thumbnail = lastThumbnail(
        header?.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails ??
            header?.thumbnail?.croppedSquareThumbnailRenderer?.thumbnail?.thumbnails
    );

    const items = collect(data, 'musicResponsiveListItemRenderer');
    const rawTracks = items.map(parseListItem);
    const tracks = unique(
        rawTracks.map((t) =>
            t
                ? {
                      ...t,
                      artist: t.artist || artist,
                      album: t.album || title,
                      thumbnail: t.thumbnail || thumbnail,
                  }
                : null
        )
    );
    return { title, artist, year, thumbnail, tracks };
};

export const getYTLyrics = async (videoId: string): Promise<string | null> => {
    try {
        const nextData = await post('next', { videoId });
        const tabs = collect(nextData, 'tabRenderer');
        let lyricsBrowseId: string | undefined;
        for (const tab of tabs) {
            const bid = tab?.endpoint?.browseEndpoint?.browseId;
            if (typeof bid === 'string' && (bid.startsWith('MPLYt') || tab?.title === 'Lyrics')) {
                lyricsBrowseId = bid;
                break;
            }
        }
        if (!lyricsBrowseId) return null;

        const browseData = await post('browse', { browseId: lyricsBrowseId });
        const descShelves = collect(browseData, 'musicDescriptionShelfRenderer');
        for (const shelf of descShelves) {
            const runs = shelf?.description?.runs;
            if (Array.isArray(runs) && runs.length > 0) {
                const text = runs.map((r: any) => r?.text ?? '').join('').trim();
                if (text.length > 0) return decodeEntities(text);
            }
        }
        return null;
    } catch {
        return null;
    }
};

export interface YTStream {
    url: string;
    userAgent: string;
    bitrate: number;
}

const VR_VERSION = '1.60.19';
export const VR_USER_AGENT = `com.google.android.apps.youtube.vr.oculus/${VR_VERSION} (Linux; U; Android 12L; Quest 3 Build/SQ3A.220605.009.A1) gzip`;

/**
 * Resolve direct audio URL via YouTube's ANDROID_VR Innertube client.
 */
export const getYTStream = async (videoId: string): Promise<YTStream | null> => {
    if (!visitorData) {
        try {
            await post('search', { query: 'music', params: SONGS_FILTER });
        } catch {
            // continue without visitor data
        }
    }
    const client: Record<string, unknown> = {
        clientName: 'ANDROID_VR',
        clientVersion: VR_VERSION,
        deviceMake: 'Oculus',
        deviceModel: 'Quest 3',
        osName: 'Android',
        osVersion: '12L',
        androidSdkVersion: 32,
        hl: 'en',
        gl: 'IN',
    };
    if (visitorData) client.visitorData = visitorData;
    const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'User-Agent': VR_USER_AGENT,
        'X-YouTube-Client-Name': '28',
        'X-YouTube-Client-Version': VR_VERSION,
    };
    if (visitorData) headers['X-Goog-Visitor-Id'] = visitorData;

    const res = await axios.post(
        'https://www.youtube.com/youtubei/v1/player',
        { context: { client }, videoId, contentCheckOk: true, racyCheckOk: true },
        { timeout: 8000, params: { prettyPrint: 'false' }, headers }
    );
    const playability = res.data?.playabilityStatus;
    if (playability && playability.status && playability.status !== 'OK') {
        throw new Error(`${playability.status}${playability.reason ? `: ${playability.reason}` : ''}`);
    }
    const formats: any[] = res.data?.streamingData?.adaptiveFormats ?? [];
    const mp4Audio = formats
        .filter((f) => typeof f?.url === 'string' && String(f?.mimeType).startsWith('audio/mp4'))
        .sort((a, b) => (b.bitrate ?? 0) - (a.bitrate ?? 0))[0];
    const anyAudio =
        mp4Audio ??
        formats
            .filter((f) => typeof f?.url === 'string' && String(f?.mimeType).startsWith('audio/'))
            .sort((a, b) => (b.bitrate ?? 0) - (a.bitrate ?? 0))[0];
    if (!anyAudio) throw new Error('no direct audio stream returned');
    return {
        url: anyAudio.url,
        userAgent: VR_USER_AGENT,
        bitrate: Math.round((anyAudio.bitrate ?? 0) / 1000),
    };
};
