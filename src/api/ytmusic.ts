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

let visitorData: string | undefined;

const clientVersion = (): string => {
    const d = new Date(Date.now() - 2 * 86400000);
    const pad = (n: number) => String(n).padStart(2, '0');
    return `1.${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}.01.00`;
};

const http = axios.create({
    timeout: 7000,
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
    if (videoType && !OFFICIAL_TYPES.includes(videoType)) return null; // skip user uploads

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

export interface YTStream {
    url: string;
    userAgent: string;
    bitrate: number;
}

const VR_VERSION = '1.65.10';
const VR_USER_AGENT = `com.google.android.apps.youtube.vr.oculus/${VR_VERSION} (Linux; U; Android 12L; eureka-user Build/SQ3A.220605.009.A1) gzip`;

/**
 * Best-effort direct audio URL (last-resort fallback only: YouTube rotates which clients
 * may stream without a PO token, so this can stop working without any app change).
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
        { timeout: 7000, params: { prettyPrint: 'false' }, headers }
    );
    const formats: any[] = res.data?.streamingData?.adaptiveFormats ?? [];
    const audio = formats
        .filter((f) => typeof f?.url === 'string' && String(f?.mimeType).startsWith('audio/mp4'))
        .sort((a, b) => (b.bitrate ?? 0) - (a.bitrate ?? 0))[0];
    if (!audio) return null;
    return { url: audio.url, userAgent: VR_USER_AGENT, bitrate: Math.round((audio.bitrate ?? 0) / 1000) };
};
