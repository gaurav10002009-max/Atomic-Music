import axios from 'axios';
import { decodeEntities } from '../utils/text';

const API_URL = 'https://www.jiosaavn.com/api.php';
const BASE_PARAMS = { _format: 'json', _marker: '0', api_version: '4', ctx: 'web6dot0' };

/** "Trending Today" editorial playlist. */
export const TRENDING_PLAYLIST_TOKEN = '8MT-LQlP35c_';

export type SaavnBitrate = '320' | '128' | '64' | '32';

export interface SaavnArtist {
    id?: string;
    name: string;
}

export interface SaavnSong {
    id: string;
    title: string;
    subtitle?: string;
    image?: string;
    year?: string;
    language?: string;
    // legacy (non api_version=4) shapes, returned by some radio endpoints
    song?: string;
    primary_artists?: string;
    album?: string;
    duration?: string;
    encrypted_media_url?: string;
    more_info?: {
        album?: string;
        duration?: string;
        encrypted_media_url?: string;
        '320kbps'?: string;
        music?: string;
        singers?: string;
        artistMap?: {
            primary_artists?: SaavnArtist[];
            artists?: SaavnArtist[];
        };
    };
}

const http = axios.create({
    timeout: 7000,
    responseType: 'text',
    transformResponse: (data: unknown) => data,
    headers: {
        Accept: 'application/json, text/plain, */*',
        'User-Agent':
            'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36',
    },
});

const parseJson = (text: unknown): any => {
    if (typeof text !== 'string') return text;
    const start = text.search(/[[{]/);
    if (start < 0) throw new Error('JioSaavn returned a non-JSON response');
    return JSON.parse(text.slice(start));
};

const call = async (
    method: string,
    params: Record<string, string | number | undefined> = {}
): Promise<any> => {
    const res = await http.get<string>(API_URL, {
        params: { __call: method, ...BASE_PARAMS, ...params },
    });
    return parseJson(res.data);
};

const asSongs = (data: unknown): SaavnSong[] => {
    if (!Array.isArray(data)) return [];
    return data.filter(
        (s: any) =>
            s &&
            typeof s === 'object' &&
            typeof s.id === 'string' &&
            typeof (s.title ?? s.song) === 'string' &&
            (s.type === undefined || s.type === '' || s.type === 'song')
    ) as SaavnSong[];
};

export const searchSaavnSongs = async (query: string, limit = 20): Promise<SaavnSong[]> => {
    const data = await call('search.getResults', { q: query, p: 1, n: limit });
    return asSongs(data?.results ?? data);
};

export const getSaavnSongsByIds = async (ids: string[]): Promise<SaavnSong[]> => {
    const data = await call('song.getDetails', { pids: ids.join(',') });
    const list = Array.isArray(data?.songs)
        ? data.songs
        : Array.isArray(data)
        ? data
        : Object.values(data ?? {});
    return asSongs(list);
};

export const getSaavnPlaylistSongs = async (token: string, limit = 30): Promise<SaavnSong[]> => {
    const data = await call('webapi.get', {
        token,
        type: 'playlist',
        p: 1,
        n: limit,
        includeMetaTags: 0,
    });
    return asSongs(data?.list ?? data?.songs ?? []);
};

export const getSaavnTrending = (limit = 25): Promise<SaavnSong[]> =>
    getSaavnPlaylistSongs(TRENDING_PLAYLIST_TOKEN, limit);

export interface SaavnChart {
    id: string;
    title: string;
    token: string;
}

const tokenFromUrl = (url?: string): string =>
    url ? url.replace(/\/+$/, '').split('/').pop() ?? '' : '';

export const getSaavnCharts = async (): Promise<SaavnChart[]> => {
    const data = await call('content.getCharts');
    if (!Array.isArray(data)) return [];
    return data
        .map((c: any) => ({
            id: String(c?.id ?? ''),
            title: decodeEntities(c?.title),
            token: tokenFromUrl(c?.perma_url),
        }))
        .filter((c) => c.id && c.title && c.token);
};

/** "Similar songs" for a track. */
export const getSaavnRecommendations = async (songId: string, limit = 25): Promise<SaavnSong[]> => {
    const data = await call('reco.getreco', { pid: songId });
    return asSongs(Array.isArray(data) ? data : data?.songs ?? data?.list ?? []).slice(0, limit);
};

/** Entity radio station seeded with one song. */
export const getSaavnRadio = async (songId: string, limit = 25): Promise<SaavnSong[]> => {
    const station = await call('webradio.createEntityStation', {
        entity_id: JSON.stringify([songId]),
        entity_type: 'queue',
        ctx: 'android',
    });
    const stationId = station?.stationid;
    if (typeof stationId !== 'string') return [];
    const data = await call('webradio.getSong', {
        stationid: stationId,
        k: limit,
        next: 1,
        ctx: 'android',
    });
    const items: unknown[] = data && typeof data === 'object' ? Object.values(data) : [];
    return asSongs(items.map((it: any) => it?.song ?? it)).slice(0, limit);
};

/** Exchange the encrypted media URL for a signed CDN URL at the requested bitrate. */
export const getSaavnStreamUrl = async (
    encryptedMediaUrl: string,
    bitrate: SaavnBitrate,
    songId?: string
): Promise<string | null> => {
    const data = await call('song.generateAuthToken', {
        url: encryptedMediaUrl,
        bitrate,
        pid: songId,
    });
    const url = data?.auth_url;
    return typeof url === 'string' && url.startsWith('http') ? url : null;
};
