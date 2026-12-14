import axios from 'axios';
import * as FileSystem from 'expo-file-system';
import { getYTStream } from '../api/ytmusic';
import {
    SaavnBitrate,
    buildSaavnCdnUrl,
    decryptSaavnMediaUrl,
    getSaavnSongsByIds,
} from '../api/saavn';
import { deleteCache, getCache, setCache } from '../db/queries/cache';
import { getStoredLocalPath } from '../db/queries/tracks';
import { saavnProvider } from '../providers/SaavnProvider';
import { UnifiedTrack } from '../providers/types';
import { ytMusicProvider } from '../providers/YTMusicProvider';
import { AudioQuality, usePreferencesStore } from '../store/preferencesStore';
import { mapLimit } from '../utils/async';

export type StreamSource = 'offline' | 'saavn' | 'ytmusic';

export interface ResolvedStream {
    url: string;
    userAgent?: string;
    bitrate?: number;
    source: StreamSource;
}

export interface ResolveResult {
    stream: ResolvedStream | null;
    /** Human readable reasons collected while trying providers (shown in the failure toast). */
    reasons: string[];
}

interface CacheEntry {
    stream: ResolvedStream;
    expiresAt: number;
}

const DEFAULT_TTL_MS = 45 * 60 * 1000;
const SAAVN_TTL_MS = 12 * 60 * 60 * 1000; // CDN links are permanent; this only bounds the cache
const MAX_TTL_MS = 5 * 60 * 60 * 1000;
const SAFETY_MARGIN_MS = 5 * 60 * 1000;

const memory = new Map<string, CacheEntry>();
const inflight = new Map<string, Promise<ResolveResult>>();
const sourceByTrack = new Map<string, StreamSource>();

const cacheKey = (track: UnifiedTrack, quality: AudioQuality) => `stream:v3:${track.id}:${quality}`;

const errMsg = (error: unknown): string => {
    const e = error as any;
    const status = e?.response?.status;
    if (status) return `HTTP ${status}`;
    const message = String(e?.message ?? e ?? 'unknown error');
    return message.length > 120 ? `${message.slice(0, 117)}...` : message;
};

/** Which provider produced the stream that is (or was last) loaded for this track. */
export const getStreamSource = (trackId: string): StreamSource | undefined => sourceByTrack.get(trackId);

const ttlFor = (stream: ResolvedStream): number => {
    if (stream.source === 'saavn') return SAAVN_TTL_MS;
    const match = stream.url.match(/[?&](?:expires?|exp)=(\d{9,11})/i);
    if (match) {
        const msLeft = Number(match[1]) * 1000 - Date.now() - SAFETY_MARGIN_MS;
        return Math.max(0, Math.min(msLeft, MAX_TTL_MS));
    }
    return DEFAULT_TTL_MS;
};

/** high -> 320 kbps, medium -> 160 kbps, low -> 96 kbps (each falls back to the next lower one). */
const bitrateOrder = (quality: AudioQuality, has320: boolean | undefined): SaavnBitrate[] => {
    if (quality === 'low') return ['96'];
    if (quality === 'medium') return ['160', '96'];
    return has320 === false ? ['160', '96'] : ['320', '160', '96'];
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

/**
 * JioSaavn CDN probe. Only a definite "this file does not exist / is forbidden" answer rejects a bitrate;
 * network hiccups are treated as "unknown" so a flaky connection never blocks playback.
 */
const saavnUrlExists = async (url: string): Promise<boolean> => {
    try {
        const res = await axios.head(url, { timeout: 4000, validateStatus: () => true });
        return ![403, 404, 410].includes(res.status);
    } catch {
        return true;
    }
};

const resolveSaavn = async (
    track: UnifiedTrack,
    quality: AudioQuality,
    reasons: string[]
): Promise<ResolvedStream | null> => {
    let encrypted = track.encryptedMediaUrl;
    let has320 = track.hasHighQuality;
    if (!encrypted) {
        try {
            const [song] = await getSaavnSongsByIds([track.providerTrackId]);
            encrypted = song?.more_info?.encrypted_media_url ?? song?.encrypted_media_url;
            has320 = song?.more_info?.['320kbps'] === 'true';
        } catch (error) {
            reasons.push(`JioSaavn lookup failed (${errMsg(error)})`);
            return null;
        }
    }
    if (!encrypted) {
        reasons.push('JioSaavn has no media URL for this song');
        return null;
    }
    const decrypted = decryptSaavnMediaUrl(encrypted);
    if (!decrypted) {
        reasons.push('JioSaavn media URL could not be decrypted');
        return null;
    }
    for (const bitrate of bitrateOrder(quality, has320)) {
        const url = buildSaavnCdnUrl(decrypted, bitrate);
        if (await saavnUrlExists(url)) return { url, bitrate: Number(bitrate), source: 'saavn' };
    }
    reasons.push('JioSaavn has no playable bitrate for this song');
    return null;
};

const resolveViaSaavnMatch = async (
    track: UnifiedTrack,
    quality: AudioQuality,
    reasons: string[]
): Promise<ResolvedStream | null> => {
    try {
        const match = await saavnProvider.findMatch(track);
        if (!match) {
            reasons.push('no JioSaavn match found');
            return null;
        }
        return await resolveSaavn(match, quality, reasons);
    } catch (error) {
        reasons.push(`JioSaavn match failed (${errMsg(error)})`);
        return null;
    }
};

/** ANDROID_VR resolution. No pre-flight request: googlevideo URLs are handed straight to the player with the VR User-Agent. */
const resolveYouTube = async (videoId: string, reasons: string[]): Promise<ResolvedStream | null> => {
    try {
        const stream = await getYTStream(videoId);
        if (!stream) {
            reasons.push('YouTube returned no stream');
            return null;
        }
        return {
            url: stream.url,
            userAgent: stream.userAgent,
            bitrate: stream.bitrate,
            source: 'ytmusic',
        };
    } catch (error) {
        reasons.push(`YouTube failed (${errMsg(error)})`);
        return null;
    }
};

const resolveViaYouTubeMatch = async (
    track: UnifiedTrack,
    reasons: string[]
): Promise<ResolvedStream | null> => {
    try {
        const match = await ytMusicProvider.findMatch(track);
        if (!match) {
            reasons.push('no YouTube match found');
            return null;
        }
        return await resolveYouTube(match.providerTrackId, reasons);
    } catch (error) {
        reasons.push(`YouTube match failed (${errMsg(error)})`);
        return null;
    }
};

const resolveUncached = async (
    track: UnifiedTrack,
    quality: AudioQuality,
    reasons: string[]
): Promise<ResolvedStream | null> => {
    if (track.providerId === 'ytmusic') {
        // ANDROID_VR first; on any failure go straight to the decrypted JioSaavn match.
        return (
            (await resolveYouTube(track.providerTrackId, reasons)) ??
            (await resolveViaSaavnMatch(track, quality, reasons))
        );
    }
    if (track.providerId === 'saavn') {
        return (await resolveSaavn(track, quality, reasons)) ?? (await resolveViaYouTubeMatch(track, reasons));
    }
    return (
        (await resolveViaSaavnMatch(track, quality, reasons)) ?? (await resolveViaYouTubeMatch(track, reasons))
    );
};

const remember = (track: UnifiedTrack, quality: AudioQuality, stream: ResolvedStream) => {
    sourceByTrack.set(track.id, stream.source);
    const key = cacheKey(track, quality);
    const ttl = ttlFor(stream);
    if (ttl > 60 * 1000) {
        memory.set(key, { stream, expiresAt: Date.now() + ttl });
        void setCache(key, stream, ttl);
    }
};

export const resolveStreamDetailed = async (
    track: UnifiedTrack,
    options: { force?: boolean } = {}
): Promise<ResolveResult> => {
    const offline = await getOfflineUri(track);
    if (offline && !options.force) {
        sourceByTrack.set(track.id, 'offline');
        return { stream: { url: offline, source: 'offline' }, reasons: [] };
    }

    const quality = usePreferencesStore.getState().audioQuality;
    const key = cacheKey(track, quality);

    if (!options.force) {
        const hit = memory.get(key);
        if (hit && hit.expiresAt > Date.now()) {
            sourceByTrack.set(track.id, hit.stream.source);
            return { stream: hit.stream, reasons: [] };
        }
        const stored = await getCache<ResolvedStream>(key);
        if (stored) {
            memory.set(key, { stream: stored, expiresAt: Date.now() + DEFAULT_TTL_MS / 2 });
            sourceByTrack.set(track.id, stored.source);
            return { stream: stored, reasons: [] };
        }
    }

    const pending = inflight.get(key);
    if (pending) return pending;

    const job = (async (): Promise<ResolveResult> => {
        const reasons: string[] = [];
        const stream = await resolveUncached(track, quality, reasons);
        if (stream) remember(track, quality, stream);
        return { stream, reasons };
    })().finally(() => {
        inflight.delete(key);
    });
    inflight.set(key, job);
    return job;
};

export const resolveStream = async (
    track: UnifiedTrack,
    options: { force?: boolean } = {}
): Promise<ResolvedStream | null> => (await resolveStreamDetailed(track, options)).stream;

/**
 * Used after a PlaybackError: skips the provider that just failed and goes straight to the other one
 * (YouTube failed -> decrypted JioSaavn match; JioSaavn failed -> YouTube).
 */
export const resolveFallbackStream = async (
    track: UnifiedTrack,
    failed: StreamSource | undefined
): Promise<ResolveResult> => {
    const reasons: string[] = [];
    const quality = usePreferencesStore.getState().audioQuality;
    let stream: ResolvedStream | null = null;

    if (failed !== 'saavn') {
        stream =
            track.providerId === 'saavn'
                ? await resolveSaavn(track, quality, reasons)
                : await resolveViaSaavnMatch(track, quality, reasons);
    }
    if (!stream && failed !== 'ytmusic') {
        stream =
            track.providerId === 'ytmusic'
                ? await resolveYouTube(track.providerTrackId, reasons)
                : await resolveViaYouTubeMatch(track, reasons);
    }
    if (stream) remember(track, quality, stream);
    return { stream, reasons };
};

export const invalidateStream = async (track: UnifiedTrack): Promise<void> => {
    for (const quality of ['high', 'medium', 'low'] as AudioQuality[]) {
        const key = cacheKey(track, quality);
        memory.delete(key);
        await deleteCache(key);
    }
};

/**
 * Silent warm-up used at 75% playback progress: resolves (and caches in memory + SQLite) the next track's
 * stream so the transition never waits on the network. Never throws, never shows a toast.
 */
export const preResolveStream = async (track: UnifiedTrack): Promise<ResolvedStream | null> => {
    try {
        return (await resolveStreamDetailed(track)).stream;
    } catch {
        return null;
    }
};

export const prefetchStreams = (tracks: UnifiedTrack[]): void => {
    void mapLimit(tracks, 2, (t) => resolveStream(t).catch(() => null));
};
