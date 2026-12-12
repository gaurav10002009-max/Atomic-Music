import {
    AudiusTrack,
    getAudiusStreamUrl,
    getAudiusTrending,
    searchAudiusTracks,
} from '../api/audius';
import { LanguageCode, MusicProvider, UnifiedTrack } from './types';

const mapAudiusTrack = (track: AudiusTrack, host: string): UnifiedTrack => ({
    id: `audius:${track.id}`,
    providerId: 'audius',
    providerTrackId: track.id,
    title: track.title,
    artist: track.user?.name || 'Unknown Artist',
    duration: track.duration || 0,
    artworkUrl:
        track.artwork?.['480x480'] ||
        track.artwork?.['150x150'] ||
        track.artwork?.['1000x1000'],
    streamUrl: getAudiusStreamUrl(track.id, host),
    language: 'english',
    isOffline: false,
});

export class AudiusProvider implements MusicProvider {
    readonly id = 'audius' as const;
    readonly name = 'Audius';

    async search(query: string, language?: LanguageCode): Promise<UnifiedTrack[]> {
        if (!query.trim()) {
            return [];
        }
        if (language && language !== 'all' && language !== 'english' && language !== 'instrumental') {
            // Still allow Audius search for any query, as Audius has international tracks
        }
        try {
            const { tracks, host } = await searchAudiusTracks(query);
            return tracks.map((t) => mapAudiusTrack(t, host));
        } catch (error) {
            console.warn('AudiusProvider search error:', error);
            return [];
        }
    }

    async getTrending(): Promise<UnifiedTrack[]> {
        try {
            const { tracks, host } = await getAudiusTrending(15);
            return tracks.map((t) => mapAudiusTrack(t, host));
        } catch (error) {
            console.warn('AudiusProvider trending error:', error);
            return [];
        }
    }
}
