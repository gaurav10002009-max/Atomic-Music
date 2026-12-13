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
