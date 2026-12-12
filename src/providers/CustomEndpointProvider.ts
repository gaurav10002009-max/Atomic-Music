import axios from 'axios';
import { LanguageCode, MusicProvider, UnifiedTrack } from './types';

interface RegionalTrackPayload {
    id: string;
    title: string;
    artist: string;
    album?: string;
    duration: number;
    artworkUrl?: string;
    streamUrl: string;
    language?: LanguageCode;
}

export class CustomEndpointProvider implements MusicProvider {
    readonly id = 'custom' as const;
    readonly name = 'Regional Catalog';
    private endpointUrl: string | null;

    constructor(endpointUrl: string | null = null) {
        this.endpointUrl = endpointUrl;
    }

    setEndpointUrl(url: string | null) {
        this.endpointUrl = url;
    }

    async search(query: string, language?: LanguageCode): Promise<UnifiedTrack[]> {
        if (!this.endpointUrl || !query.trim()) {
            return [];
        }

        try {
            const response = await axios.get<{ tracks: RegionalTrackPayload[] }>(
                `${this.endpointUrl}/search`,
                {
                    params: {
                        q: query.trim(),
                        lang: language && language !== 'all' ? language : undefined,
                    },
                    timeout: 8000,
                }
            );

            return (response.data?.tracks ?? []).map((item) => ({
                id: `custom:${item.id}`,
                providerId: 'custom',
                providerTrackId: item.id,
                title: item.title,
                artist: item.artist,
                album: item.album,
                duration: item.duration,
                artworkUrl: item.artworkUrl,
                streamUrl: item.streamUrl,
                language: item.language ?? 'hindi',
                isOffline: false,
            }));
        } catch (error) {
            console.warn('CustomEndpointProvider search error:', error);
            return [];
        }
    }

    async getTrending(language?: LanguageCode): Promise<UnifiedTrack[]> {
        if (!this.endpointUrl) {
            return [];
        }

        try {
            const response = await axios.get<{ tracks: RegionalTrackPayload[] }>(
                `${this.endpointUrl}/trending`,
                {
                    params: {
                        lang: language && language !== 'all' ? language : undefined,
                    },
                    timeout: 8000,
                }
            );

            return (response.data?.tracks ?? []).map((item) => ({
                id: `custom:${item.id}`,
                providerId: 'custom',
                providerTrackId: item.id,
                title: item.title,
                artist: item.artist,
                album: item.album,
                duration: item.duration,
                artworkUrl: item.artworkUrl,
                streamUrl: item.streamUrl,
                language: item.language ?? 'hindi',
                isOffline: false,
            }));
        } catch (error) {
            console.warn('CustomEndpointProvider trending error:', error);
            return [];
        }
    }
}
