import * as MediaLibrary from 'expo-media-library';
import { LanguageCode, MusicProvider, UnifiedTrack } from './types';

const stripExtension = (filename: string): string =>
    filename.replace(/\.[^/.]+$/, '');

export class LocalDeviceProvider implements MusicProvider {
    readonly id = 'local' as const;
    readonly name = 'Local Device';

    private async hasPermission(): Promise<boolean> {
        const existing = await MediaLibrary.getPermissionsAsync();
        if (existing.granted) {
            return true;
        }
        const requested = await MediaLibrary.requestPermissionsAsync();
        return requested.granted;
    }

    async scanAll(limit = 100): Promise<UnifiedTrack[]> {
        try {
            const granted = await this.hasPermission();
            if (!granted) {
                return [];
            }

            const result = await MediaLibrary.getAssetsAsync({
                mediaType: MediaLibrary.MediaType.audio,
                first: limit,
                sortBy: [MediaLibrary.SortBy.modificationTime],
            });

            return result.assets.map((asset) => ({
                id: `local:${asset.id}`,
                providerId: 'local',
                providerTrackId: asset.id,
                title: stripExtension(asset.filename),
                artist: 'Local Audio',
                duration: Math.round(asset.duration || 0),
                streamUrl: asset.uri,
                localPath: asset.uri,
                language: 'unknown',
                isOffline: true,
            }));
        } catch (error) {
            console.warn('LocalDeviceProvider scan error:', error);
            return [];
        }
    }

    async search(query: string, _language?: LanguageCode): Promise<UnifiedTrack[]> {
        const normalized = query.trim().toLowerCase();
        if (!normalized) {
            return [];
        }
        const allTracks = await this.scanAll(200);
        return allTracks.filter(
            (track) =>
                track.title.toLowerCase().includes(normalized) ||
                track.artist.toLowerCase().includes(normalized)
        );
    }
}
