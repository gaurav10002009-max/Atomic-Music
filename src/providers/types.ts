export type ProviderId = 'audius' | 'local' | 'custom';

export type LanguageCode =
    | 'hindi'
    | 'haryanvi'
    | 'english'
    | 'punjabi'
    | 'instrumental'
    | 'all'
    | 'unknown';

export interface UnifiedTrack {
    id: string; // provider:unique_id
    providerId: ProviderId;
    providerTrackId: string;
    title: string;
    artist: string;
    album?: string;
    duration: number; // in seconds
    artworkUrl?: string;
    streamUrl: string;
    localPath?: string;
    language?: LanguageCode;
    isOffline: boolean;
}

export interface MusicProvider {
    readonly id: ProviderId;
    readonly name: string;
    search(query: string, language?: LanguageCode): Promise<UnifiedTrack[]>;
    getTrending?(language?: LanguageCode): Promise<UnifiedTrack[]>;
}
