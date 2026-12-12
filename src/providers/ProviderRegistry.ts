import { AudiusProvider } from './AudiusProvider';
import { CustomEndpointProvider } from './CustomEndpointProvider';
import { LocalDeviceProvider } from './LocalDeviceProvider';
import { LanguageCode, UnifiedTrack } from './types';

class ProviderRegistry {
    readonly audius = new AudiusProvider();
    readonly local = new LocalDeviceProvider();
    readonly custom = new CustomEndpointProvider();

    async searchAll(query: string, language: LanguageCode = 'all'): Promise<UnifiedTrack[]> {
        const results = await Promise.allSettled([
            this.audius.search(query, language),
            this.local.search(query, language),
            this.custom.search(query, language),
        ]);

        const merged: UnifiedTrack[] = [];
        for (const res of results) {
            if (res.status === 'fulfilled') {
                merged.push(...res.value);
            }
        }

        if (language === 'all') {
            return merged;
        }

        // Prioritize matching language, while keeping local/unknown tracks accessible
        return merged.sort((a, b) => {
            const aMatch = a.language === language ? 0 : 1;
            const bMatch = b.language === language ? 0 : 1;
            return aMatch - bMatch;
        });
    }

    async getTrendingAll(language: LanguageCode = 'all'): Promise<UnifiedTrack[]> {
        const results = await Promise.allSettled([
            this.audius.getTrending(),
            this.custom.getTrending(language),
        ]);

        const merged: UnifiedTrack[] = [];
        for (const res of results) {
            if (res.status === 'fulfilled') {
                merged.push(...res.value);
            }
        }
        return merged;
    }

    async getLocalTracks(): Promise<UnifiedTrack[]> {
        return this.local.scanAll();
    }
}

export const providerRegistry = new ProviderRegistry();
