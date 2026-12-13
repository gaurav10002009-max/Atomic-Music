import { useMemo } from 'react';
import { COLORS, THEME_PALETTES, withAlpha } from '../config/theme';
import { usePreferencesStore } from '../store/preferencesStore';

/** Active theme palette (AMOLED / Dark / Light) + the user's live accent colour. */
export const useTheme = () => {
    const accent = usePreferencesStore((s) => s.accentColor);
    const mode = usePreferencesStore((s) => s.themeMode);

    return useMemo(() => {
        const palette = THEME_PALETTES[mode] ?? THEME_PALETTES.amoled;
        return {
            ...palette,
            error: COLORS.error,
            success: COLORS.success,
            mode,
            accent,
            accentSoft: withAlpha(accent, mode === 'light' ? 0.14 : 0.18),
        };
    }, [accent, mode]);
};
