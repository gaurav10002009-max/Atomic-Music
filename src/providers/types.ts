export type ProviderId = 'saavn' | 'ytmusic';

export interface UnifiedTrack {
    /** `${providerId}:${providerTrackId}` */
    id: string;
    providerId: ProviderId;
    providerTrackId: string;
    title: string;
    artist: string;
    album?: string;
    /** seconds */
    duration: number;
    artworkUrl?: string;
    /** Kept for DB compatibility; streams are resolved at play time. */
    streamUrl?: string;
    localPath?: string;
    isOffline?: boolean;
    language?: string;
    year?: string;
    /** JioSaavn only: lets us ask for a signed stream URL without another lookup. */
    encryptedMediaUrl?: string;
    /** JioSaavn only: whether a 320 kbps rendition exists. */
    hasHighQuality?: boolean;
}

export interface TrackCollection {
    id: string;
    title: string;
    tracks: UnifiedTrack[];
}
