export type ThemeMode = 'amoled' | 'dark' | 'light';

export interface ThemePalette {
    background: string;
    surface: string;
    surfaceElevated: string;
    textPrimary: string;
    textSecondary: string;
    textTertiary: string;
    divider: string;
    tabBar: string;
    isDark: boolean;
    statusBarStyle: 'light-content' | 'dark-content';
}

export const THEME_PALETTES: Record<ThemeMode, ThemePalette> = {
    amoled: {
        background: '#000000',
        surface: '#161618',
        surfaceElevated: '#242426',
        textPrimary: '#FFFFFF',
        textSecondary: '#8E8E93',
        textTertiary: '#636366',
        divider: '#262629',
        tabBar: '#0A0A0C',
        isDark: true,
        statusBarStyle: 'light-content',
    },
    dark: {
        background: '#121212',
        surface: '#1E1E20',
        surfaceElevated: '#2C2C2E',
        textPrimary: '#FFFFFF',
        textSecondary: '#A1A1A6',
        textTertiary: '#6E6E73',
        divider: '#2E2E32',
        tabBar: '#18181A',
        isDark: true,
        statusBarStyle: 'light-content',
    },
    light: {
        background: '#FFFFFF',
        surface: '#F2F2F7',
        surfaceElevated: '#E5E5EA',
        textPrimary: '#000000',
        textSecondary: '#6C6C70',
        textTertiary: '#AEAEB2',
        divider: '#E5E5EA',
        tabBar: '#F9F9FB',
        isDark: false,
        statusBarStyle: 'dark-content',
    },
};

export const THEME_OPTIONS: { value: ThemeMode; label: string; detail: string; swatch: string }[] = [
    { value: 'amoled', label: 'Dark AMOLED', detail: '#000000', swatch: '#000000' },
    { value: 'dark', label: 'Dark', detail: '#121212', swatch: '#121212' },
    { value: 'light', label: 'Light', detail: '#FFFFFF', swatch: '#FFFFFF' },
];

export const COLORS = {
    background: '#000000',
    surface: '#1C1C1E',
    surfaceElevated: '#2C2C2E',
    textPrimary: '#FFFFFF',
    textSecondary: '#8E8E93',
    textTertiary: '#636366',
    divider: '#2C2C2E',
    error: '#FF453A',
    success: '#30D158',
};

export const DEFAULT_ACCENT = '#FA2D48';

export const ACCENT_OPTIONS: { name: string; color: string }[] = [
    { name: 'Red', color: '#FA2D48' },
    { name: 'Orange', color: '#FF9F0A' },
    { name: 'Green', color: '#30D158' },
    { name: 'Blue', color: '#0A84FF' },
    { name: 'Purple', color: '#BF5AF2' },
    { name: 'Pink', color: '#FF6482' },
];

export const SPACING = {
    xs: 4,
    sm: 8,
    md: 16,
    lg: 24,
    xl: 32,
};

export const BORDER_RADIUS = {
    sm: 8,
    md: 12,
    lg: 16,
    xl: 22,
    round: 999,
};

export const withAlpha = (hex: string, alpha: number): string => {
    const clean = hex.replace('#', '');
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
};
