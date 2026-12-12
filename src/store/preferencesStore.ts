import { create } from 'zustand';
import { getDatabase } from '../db/database';
import { providerRegistry } from '../providers/ProviderRegistry';

export type AudioQuality = 'high' | 'medium' | 'low';

interface PreferencesState {
    geminiApiKey: string;
    customEndpointUrl: string;
    audioQuality: AudioQuality;
    accentColor: string;
    loaded: boolean;
    loadPreferences: () => Promise<void>;
    setGeminiApiKey: (key: string) => Promise<void>;
    setCustomEndpointUrl: (url: string) => Promise<void>;
    setAudioQuality: (quality: AudioQuality) => Promise<void>;
    setAccentColor: (color: string) => Promise<void>;
}

const saveSetting = async (key: string, value: string) => {
    const db = await getDatabase();
    await db.runAsync(
        'INSERT OR REPLACE INTO app_settings (key, value) VALUES (?, ?);',
        [key, value]
    );
};

export const usePreferencesStore = create<PreferencesState>((set) => ({
    geminiApiKey: '',
    customEndpointUrl: '',
    audioQuality: 'high',
    accentColor: '#D4AF37',
    loaded: false,

    loadPreferences: async () => {
        try {
            const db = await getDatabase();
            const rows = await db.getAllAsync<{ key: string; value: string }>(
                'SELECT key, value FROM app_settings;'
            );
            const map = new Map(rows.map((r) => [r.key, r.value]));
            const customUrl = map.get('custom_endpoint_url') ?? '';
            providerRegistry.custom.setEndpointUrl(customUrl || null);
            set({
                geminiApiKey: map.get('gemini_api_key') ?? '',
                customEndpointUrl: customUrl,
                audioQuality: (map.get('audio_quality') as AudioQuality) ?? 'high',
                accentColor: map.get('accent_color') ?? '#D4AF37',
                loaded: true,
            });
        } catch (error) {
            console.warn('Failed to load preferences:', error);
        }
    },

    setGeminiApiKey: async (key) => {
        await saveSetting('gemini_api_key', key);
        set({ geminiApiKey: key });
    },

    setCustomEndpointUrl: async (url) => {
        await saveSetting('custom_endpoint_url', url);
        set({ customEndpointUrl: url });
    },

    setAudioQuality: async (quality) => {
        await saveSetting('audio_quality', quality);
        set({ audioQuality: quality });
    },

    setAccentColor: async (color) => {
        await saveSetting('accent_color', color);
        set({ accentColor: color });
    },
}));
