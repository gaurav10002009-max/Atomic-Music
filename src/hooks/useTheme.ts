import { useMemo } from 'react';
import { COLORS, withAlpha } from '../config/theme';
import { usePreferencesStore } from '../store/preferencesStore';

/** Static palette + the user's live accent colour (updates every themed component instantly). */
export const useTheme = () => {
    const accent = usePreferencesStore((s) => s.accentColor);
    return useMemo(
        () => ({
            ...COLORS,
            accent,
            accentSoft: withAlpha(accent, 0.18),
        }),
        [accent]
    );
};
