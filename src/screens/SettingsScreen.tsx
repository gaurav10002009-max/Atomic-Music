import React from 'react';
import { Pressable, ScrollView, StatusBar, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { ArrowLeft, Check } from 'lucide-react-native';
import { ACCENT_OPTIONS, BORDER_RADIUS, SPACING, THEME_OPTIONS } from '../config/theme';
import { useTheme } from '../hooks/useTheme';
import { AudioQuality, usePreferencesStore } from '../store/preferencesStore';

const QUALITY_OPTIONS: { value: AudioQuality; label: string; detail: string }[] = [
    { value: 'high', label: 'High', detail: '320 kbps' },
    { value: 'medium', label: 'Medium', detail: '128 kbps' },
    { value: 'low', label: 'Low', detail: '64 kbps' },
];

const SettingsScreen = () => {
    const navigation = useNavigation();
    const theme = useTheme();
    const audioQuality = usePreferencesStore((s) => s.audioQuality);
    const accentColor = usePreferencesStore((s) => s.accentColor);
    const themeMode = usePreferencesStore((s) => s.themeMode);
    const setAudioQuality = usePreferencesStore((s) => s.setAudioQuality);
    const setAccentColor = usePreferencesStore((s) => s.setAccentColor);
    const setThemeMode = usePreferencesStore((s) => s.setThemeMode);

    return (
        <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]} edges={['top']}>
            <StatusBar barStyle={theme.statusBarStyle} />
            <View style={styles.header}>
                <Pressable onPress={() => navigation.goBack()} style={styles.backButton} hitSlop={8}>
                    <ArrowLeft size={24} color={theme.accent} />
                </Pressable>
            </View>
            <ScrollView contentContainerStyle={styles.content}>
                <Text style={[styles.title, { color: theme.textPrimary }]}>Settings</Text>

                <Text style={[styles.sectionLabel, { color: theme.textSecondary }]}>APPEARANCE</Text>
                <View style={[styles.card, { backgroundColor: theme.surface }]}>
                    {THEME_OPTIONS.map((option, index) => {
                        const selected = option.value === themeMode;
                        return (
                            <Pressable
                                key={option.value}
                                style={[
                                    styles.row,
                                    index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.divider },
                                ]}
                                onPress={() => void setThemeMode(option.value)}
                            >
                                <View style={styles.themeLeft}>
                                    <View
                                        style={[
                                            styles.themePreview,
                                            {
                                                backgroundColor: option.swatch,
                                                borderColor: theme.divider,
                                            },
                                        ]}
                                    />
                                    <Text style={[styles.rowLabel, { color: theme.textPrimary }]}>
                                        {option.label}
                                    </Text>
                                </View>
                                <View style={styles.rowRight}>
                                    <Text style={[styles.rowDetail, { color: theme.textSecondary }]}>
                                        {option.detail}
                                    </Text>
                                    {selected && <Check size={20} color={theme.accent} strokeWidth={3} />}
                                </View>
                            </Pressable>
                        );
                    })}
                </View>

                <Text style={[styles.sectionLabel, { color: theme.textSecondary }]}>ACCENT COLOR</Text>
                <View style={[styles.card, { backgroundColor: theme.surface }]}>
                    <View style={styles.swatchRow}>
                        {ACCENT_OPTIONS.map((option) => {
                            const selected = option.color === accentColor;
                            return (
                                <Pressable
                                    key={option.color}
                                    onPress={() => void setAccentColor(option.color)}
                                    style={[
                                        styles.swatch,
                                        { backgroundColor: option.color },
                                        selected && {
                                            borderWidth: 3,
                                            borderColor: theme.textPrimary,
                                        },
                                    ]}
                                    accessibilityLabel={option.name}
                                >
                                    {selected && <Check size={20} color="#FFFFFF" strokeWidth={3} />}
                                </Pressable>
                            );
                        })}
                    </View>
                </View>

                <Text style={[styles.sectionLabel, { color: theme.textSecondary }]}>
                    STREAMING QUALITY
                </Text>
                <View style={[styles.card, { backgroundColor: theme.surface }]}>
                    {QUALITY_OPTIONS.map((option, index) => {
                        const selected = option.value === audioQuality;
                        return (
                            <Pressable
                                key={option.value}
                                style={[
                                    styles.row,
                                    index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.divider },
                                ]}
                                onPress={() => void setAudioQuality(option.value)}
                            >
                                <Text style={[styles.rowLabel, { color: theme.textPrimary }]}>
                                    {option.label}
                                </Text>
                                <View style={styles.rowRight}>
                                    <Text style={[styles.rowDetail, { color: theme.textSecondary }]}>
                                        {option.detail}
                                    </Text>
                                    {selected && <Check size={20} color={theme.accent} strokeWidth={3} />}
                                </View>
                            </Pressable>
                        );
                    })}
                </View>
                <Text style={[styles.footnote, { color: theme.textSecondary }]}>
                    Applies to songs you start next. If a song has no 320 kbps version, the next best quality is
                    used. Songs streamed via YouTube Music use the highest available audio stream.
                </Text>
            </ScrollView>
        </SafeAreaView>
    );
};

const styles = StyleSheet.create({
    container: { flex: 1 },
    header: { paddingHorizontal: 12, paddingTop: 6 },
    backButton: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
    content: { paddingHorizontal: 20, paddingBottom: 40 },
    title: { fontSize: 34, fontWeight: '800', letterSpacing: -0.6, marginBottom: 8 },
    sectionLabel: {
        fontSize: 13,
        fontWeight: '600',
        letterSpacing: 0.5,
        marginTop: SPACING.lg,
        marginBottom: 8,
        marginLeft: 4,
    },
    card: { borderRadius: BORDER_RADIUS.lg, overflow: 'hidden' },
    themeLeft: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    themePreview: {
        width: 24,
        height: 24,
        borderRadius: 12,
        borderWidth: 1,
    },
    swatchRow: { flexDirection: 'row', justifyContent: 'space-between', padding: 16 },
    swatch: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
    row: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 16,
        height: 52,
    },
    rowLabel: { fontSize: 16, fontWeight: '500' },
    rowRight: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    rowDetail: { fontSize: 15 },
    footnote: { fontSize: 13, lineHeight: 18, marginTop: 10, marginLeft: 4 },
});

export default SettingsScreen;
