import axios from 'axios';
import * as FileSystem from 'expo-file-system';
import { getYTStream } from '../api/ytmusic';
import { SaavnBitrate, getSaavnSongsByIds, getSaavnStreamUrl } from '../api/saavn';
import { deleteCache, getCache, setCache } from '../db/queries/cache';
import { getStoredLocalPath } from '../db/queries/tracks';
import { saavnProvider } from '../providers/SaavnProvider';
import { UnifiedTrack } from '../providers/types';
import { ytMusicProvider } from '../providers/YTMusicProvider';
import { AudioQuality, usePreferencesStore } from '../store/preferencesStore';
import { mapLimit } from '../utils/async';

export interface ResolvedStream {
    url: string;
    userAgent?: string;
    bitrate?: number;
    source: 'offline' | 'saavn' | 'ytmusic';
}

interface CacheEntry {
    stream: ResolvedStream;
    expiresAt: number;
}

const DEFAULT_TTL_MS = 45 * 60 * 1000;
const MAX_TTL_MS = 5 * 60 * 60 * 1000;
const SAFETY_MARGIN_MS = 5 * 60 * 1000;

const memory = new Map<string, CacheEntry>();
const inflight = new Map<string, Promise<ResolvedStream | null>>();

const cacheKey = (track: UnifiedTrack, quality: AudioQuality) => `stream:v2:${track.id}:${quality}`;

const ttlFor = (url: string): number => {
    const match = url.match(/[?&](?:expires?|exp)=(\d{9,11})/i);
    if (match) {
        const msLeft = Number(match[1]) * 1000 - Date.now() - SAFETY_MARGIN_MS;
        return Math.max(0, Math.min(msLeft, MAX_TTL_MS));
    }
    return DEFAULT_TTL_MS;
};

const bitrateOrder = (quality: AudioQuality, has320: boolean | undefined): SaavnBitrate[] => {
    if (quality === 'low') return ['64', '32'];
    if (quality === 'medium') return ['128', '64'];
    return has320 === false ? ['128', '64'] : ['320', '128'];
};

const getOfflineUri = async (track: UnifiedTrack): Promise<string | null> => {
    const uri = track.localPath ?? (await getStoredLocalPath(track.id));
    if (!uri) return null;
    try {
        const info = await FileSystem.getInfoAsync(uri);
        return info.exists ? uri : null;
    } catch {
        return null;
    }
};

const verifyStreamUrl = async (url: string, userAgent?: string): Promise<boolean> => {
    try {
        const res = await axios.get(url, {
            timeout: 3500,
            responseType: 'arraybuffer',
            headers: {
                ...(userAgent ? { 'User-Agent': userAgent } : {}),
                Range: 'bytes=0-1',
            },
            validateStatus: (status) => status >= 200 && status < 400,
        });
        return res.status >= 200 && res.status < 400;
    } catch {
        return false;
    }
};

const resolveSaavn = async (track: UnifiedTrack, quality: AudioQuality): Promise<ResolvedStream | null> => {
    let encrypted = track.encryptedMediaUrl;
    let has320 = track.hasHighQuality;
    if (!encrypted) {
        const [song] = await getSaavnSongsByIds([track.providerTrackId]);
        encrypted = song?.more_info?.encrypted_media_url ?? song?.encrypted_media_url;
        has320 = song?.more_info?.['320kbps'] === 'true';
    }
    if (!encrypted) return null;
    for (const bitrate of bitrateOrder(quality, has320)) {
        try {
            const url = await getSaavnStreamUrl(encrypted, bitrate, track.providerTrackId);
            if (url) return { url, bitrate: Number(bitrate), source: 'saavn' };
        } catch {
            // try the next lower bitrate
        }
    }
    return null;
};

const resolveViaSaavnMatch = async (
    track: UnifiedTrack,
    quality: AudioQuality
): Promise<ResolvedStream | null> => {
    try {
        const match = await saavnProvider.findMatch(track);
        return match ? await resolveSaavn(match, quality) : null;
    } catch {
        return null;
    }
};

const resolveYouTube = async (videoId: string): Promise<ResolvedStream | null> => {
    try {
        const stream = await getYTStream(videoId);
        if (!stream) return null;
        // Guard against 403 Forbidden before TrackPlayer loads the URL
        const reachable = await verifyStreamUrl(stream.url, stream.userAgent);
        if (!reachable) return null;
        return {
            url: stream.url,
            userAgent: stream.userAgent,
            bitrate: stream.bitrate,
            source: 'ytmusic',
        };
    } catch {
        return null;
    }
};

const resolveViaYouTubeMatch = async (track: UnifiedTrack): Promise<ResolvedStream | null> => {
    try {
        const match = await ytMusicProvider.findMatch(track);
        return match ? await resolveYouTube(match.providerTrackId) : null;
    } catch {
        return null;
    }
};

const resolveUncached = async (
    track: UnifiedTrack,
    quality: AudioQuality
): Promise<ResolvedStream | null> => {
    if (track.providerId === 'ytmusic') {
        // Try ANDROID_VR Innertube client first; if it fails or 403s, fall back to JioSaavn match
        return (await resolveYouTube(track.providerTrackId)) ?? (await resolveViaSaavnMatch(track, quality));
    }
    if (track.providerId === 'saavn') {
        return (await resolveSaavn(track, quality)) ?? (await resolveViaYouTubeMatch(track));
    }
    return (await resolveViaSaavnMatch(track, quality)) ?? (await resolveViaYouTubeMatch(track));
};

export const resolveStream = async (
    track: UnifiedTrack,
    options: { force?: boolean } = {}
): Promise<ResolvedStream | null> => {
    const offline = await getOfflineUri(track);
    if (offline && !options.force) return { url: offline, source: 'offline' };

    const quality = usePreferencesStore.getState().audioQuality;
    const key = cacheKey(track, quality);

    if (!options.force) {
        const hit = memory.get(key);
        if (hit && hit.expiresAt > Date.now()) return hit.stream;
        const stored = await getCache<ResolvedStream>(key);
        if (stored) {
            memory.set(key, { stream: stored, expiresAt: Date.now() + DEFAULT_TTL_MS / 2 });
            return stored;
        }
    }

    const pending = inflight.get(key);
    if (pending) return pending;

    const job = (async () => {
        const stream = await resolveUncached(track, quality);
        if (stream) {
            const ttl = ttlFor(stream.url);
            if (ttl > 60 * 1000) {
                memory.set(key, { stream, expiresAt: Date.now() + ttl });
                void setCache(key, stream, ttl);
            }
        }
        return stream;
    })().finally(() => {
        inflight.delete(key);
    });
    inflight.set(key, job);
    return job;
};

export const invalidateStream = async (track: UnifiedTrack): Promise<void> => {
    for (const quality of ['high', 'medium', 'low'] as AudioQuality[]) {
        const key = cacheKey(track, quality);
        memory.delete(key);
        await deleteCache(key);
    }
};

export const prefetchStreams = (tracks: UnifiedTrack[]): void => {
    void mapLimit(tracks, 2, (t) => resolveStream(t).catch(() => null));
};
