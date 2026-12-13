import axios from 'axios';
import CryptoJS from 'crypto-js';
import { decodeEntities, resizeArtwork } from '../utils/text';

const API_URL = 'https://www.jiosaavn.com/api.php';
const BASE_PARAMS = { _format: 'json', _marker: '0', api_version: '4', ctx: 'web6dot0' };

/** "Trending Today" editorial playlist. */
export const TRENDING_PLAYLIST_TOKEN = '8MT-LQlP35c_';

export type SaavnBitrate = '320' | '160' | '96';

/** JioSaavn's public DES key for `encrypted_media_url`. */
const DES_KEY = '38346591';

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

export interface SaavnAlbum {
    id: string;
    title: string;
    artist: string;
    image?: string;
    year?: string;
    language?: string;
    token?: string;
}

const http = axios.create({
    timeout: 8000,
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

const tokenFromUrl = (url?: string): string =>
    url ? url.replace(/\/+$/, '').split('/').pop() ?? '' : '';

const parseAlbum = (a: any): SaavnAlbum | null => {
    if (!a || typeof a !== 'object') return null;
    const id = String(a.id ?? a.albumid ?? '');
    const title = decodeEntities(a.title ?? a.name ?? '');
    if (!id || !title) return null;
    const artistsArr = a?.more_info?.artistMap?.primary_artists ?? a?.more_info?.artistMap?.artists;
    const artist = Array.isArray(artistsArr) && artistsArr.length > 0
        ? artistsArr.map((x: any) => decodeEntities(x?.name)).filter(Boolean).join(', ')
        : decodeEntities(a.subtitle ?? a.primary_artists ?? a.more_info?.music ?? '');
    return {
        id,
        title,
        artist,
        image: resizeArtwork(a.image, 500),
        year: a.year ? String(a.year) : undefined,
        language: a.language ? String(a.language) : undefined,
        token: tokenFromUrl(a.perma_url),
    };
};

export const searchSaavnSongs = async (query: string, limit = 20): Promise<SaavnSong[]> => {
    const data = await call('search.getResults', { q: query, p: 1, n: limit });
    return asSongs(data?.results ?? data);
};

export const searchSaavnAlbums = async (query: string, limit = 12): Promise<SaavnAlbum[]> => {
    const data = await call('search.getAlbumResults', { q: query, p: 1, n: limit });
    const results = Array.isArray(data?.results) ? data.results : [];
    return results.map(parseAlbum).filter((x: SaavnAlbum | null): x is SaavnAlbum => x !== null);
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

export const getSaavnAlbumSongs = async (
    albumId: string,
    token?: string
): Promise<{ album: SaavnAlbum | null; tracks: SaavnSong[] }> => {
    const data = token
        ? await call('webapi.get', { token, type: 'album', includeMetaTags: 0 })
        : await call('content.getAlbumDetails', { albumid: albumId });
    const album = parseAlbum(data);
    const tracks = asSongs(data?.list ?? data?.songs ?? []);
    return { album, tracks };
};

export const getSaavnTrending = (limit = 25): Promise<SaavnSong[]> =>
    getSaavnPlaylistSongs(TRENDING_PLAYLIST_TOKEN, limit);

export const getSaavnLaunchData = async (): Promise<{
    albums: SaavnAlbum[];
    trending: SaavnSong[];
}> => {
    try {
        const data = await call('webapi.getLaunchData', {});
        const rawAlbums = Array.isArray(data?.new_albums) ? data.new_albums : [];
        const albums = rawAlbums
            .map(parseAlbum)
            .filter((x: SaavnAlbum | null): x is SaavnAlbum => x !== null);
        const trending = asSongs(data?.new_trending ?? []);
        return { albums, trending };
    } catch {
        return { albums: [], trending: [] };
    }
};

export interface SaavnChart {
    id: string;
    title: string;
    token: string;
}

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

/**
 * Locally decrypts JioSaavn's `encrypted_media_url` (DES-ECB, PKCS7, base64 input, key 38346591).
 * Returns the base preview CDN URL, or null when the payload is invalid.
 */
export const decryptSaavnMediaUrl = (encrypted: string): string | null => {
    try {
        const raw = encrypted.includes('%') ? decodeURIComponent(encrypted) : encrypted;
        const key = CryptoJS.enc.Utf8.parse(DES_KEY);
        const params = CryptoJS.lib.CipherParams.create({
            ciphertext: CryptoJS.enc.Base64.parse(raw.trim().replace(/ /g, '+')),
        });
        const out = CryptoJS.DES.decrypt(params, key, {
            mode: CryptoJS.mode.ECB,
            padding: CryptoJS.pad.Pkcs7,
        });
        const url = out.toString(CryptoJS.enc.Utf8).trim();
        return url.startsWith('http') ? url : null;
    } catch {
        return null;
    }
};

/** Rewrites a decrypted preview URL into a permanent `aac.saavncdn.com/..._<bitrate>.mp4` URL. */
export const buildSaavnCdnUrl = (decryptedUrl: string, bitrate: SaavnBitrate): string =>
    decryptedUrl
        .replace(/^http:\/\//, 'https://')
        .replace('preview.saavncdn.com', 'aac.saavncdn.com')
        .replace(/_(?:12|48|96|160|320)(?:_p)?\.mp4/, `_${bitrate}.mp4`);

/** Direct, permanent CDN URL for an encrypted media URL at the requested bitrate (no network call). */
export const getSaavnStreamUrl = async (
    encryptedMediaUrl: string,
    bitrate: SaavnBitrate,
    _songId?: string
): Promise<string | null> => {
    const decrypted = decryptSaavnMediaUrl(encryptedMediaUrl);
    return decrypted ? buildSaavnCdnUrl(decrypted, bitrate) : null;
};
