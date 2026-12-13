import { create } from 'zustand';
import { ACCENT_OPTIONS, DEFAULT_ACCENT, ThemeMode } from '../config/theme';
import { getDatabase } from '../db/database';

export type AudioQuality = 'high' | 'medium' | 'low';

interface PreferencesState {
    audioQuality: AudioQuality;
    accentColor: string;
    themeMode: ThemeMode;
    loaded: boolean;
    loadPreferences: () => Promise<void>;
    setAudioQuality: (quality: AudioQuality) => Promise<void>;
    setAccentColor: (color: string) => Promise<void>;
    setThemeMode: (mode: ThemeMode) => Promise<void>;
}

const QUALITIES: AudioQuality[] = ['high', 'medium', 'low'];
const THEMES: ThemeMode[] = ['amoled', 'dark', 'light'];

const saveSetting = async (key: string, value: string) => {
    try {
        const db = await getDatabase();
        await db.runAsync('INSERT OR REPLACE INTO app_settings (key, value) VALUES (?, ?);', [
            key,
            value,
        ]);
    } catch (error) {
        console.warn('Failed to save setting:', key, error);
    }
};

export const usePreferencesStore = create<PreferencesState>((set) => ({
    audioQuality: 'high',
    accentColor: DEFAULT_ACCENT,
    themeMode: 'amoled',
    loaded: false,

    loadPreferences: async () => {
        try {
            const db = await getDatabase();
            const rows = await db.getAllAsync<{ key: string; value: string }>(
                'SELECT key, value FROM app_settings;'
            );
            const map = new Map(rows.map((r) => [r.key, r.value]));
            const quality = map.get('audio_quality') as AudioQuality | undefined;
            const accent = map.get('accent_color');
            const theme = map.get('theme_mode') as ThemeMode | undefined;
            set({
                audioQuality: quality && QUALITIES.includes(quality) ? quality : 'high',
                accentColor:
                    accent && ACCENT_OPTIONS.some((o) => o.color === accent) ? accent : DEFAULT_ACCENT,
                themeMode: theme && THEMES.includes(theme) ? theme : 'amoled',
                loaded: true,
            });
        } catch (error) {
            console.warn('Failed to load preferences:', error);
            set({ loaded: true });
        }
    },

    setAudioQuality: async (quality) => {
        set({ audioQuality: quality });
        await saveSetting('audio_quality', quality);
    },

    setAccentColor: async (color) => {
        set({ accentColor: color });
        await saveSetting('accent_color', color);
    },

    setThemeMode: async (mode) => {
        set({ themeMode: mode });
        await saveSetting('theme_mode', mode);
    },
}));
