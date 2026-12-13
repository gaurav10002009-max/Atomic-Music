import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { ArrowLeft, Check } from 'lucide-react-native';
import { ACCENT_OPTIONS, BORDER_RADIUS, COLORS, SPACING } from '../config/theme';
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
    const setAudioQuality = usePreferencesStore((s) => s.setAudioQuality);
    const setAccentColor = usePreferencesStore((s) => s.setAccentColor);

    return (
        <SafeAreaView style={styles.container} edges={['top']}>
            <View style={styles.header}>
                <Pressable onPress={() => navigation.goBack()} style={styles.backButton} hitSlop={8}>
                    <ArrowLeft size={24} color={theme.accent} />
                </Pressable>
            </View>
            <ScrollView contentContainerStyle={styles.content}>
                <Text style={styles.title}>Settings</Text>

                <Text style={styles.sectionLabel}>ACCENT COLOR</Text>
                <View style={styles.card}>
                    <View style={styles.swatchRow}>
                        {ACCENT_OPTIONS.map((option) => {
                            const selected = option.color === accentColor;
                            return (
                                <Pressable
                                    key={option.color}
                                    onPress={() => void setAccentColor(option.color)}
                                    style={[styles.swatch, { backgroundColor: option.color }, selected && styles.swatchSelected]}
                                    accessibilityLabel={option.name}
                                >
                                    {selected && <Check size={20} color="#FFFFFF" strokeWidth={3} />}
                                </Pressable>
                            );
                        })}
                    </View>
                </View>

                <Text style={styles.sectionLabel}>STREAMING QUALITY</Text>
                <View style={styles.card}>
                    {QUALITY_OPTIONS.map((option, index) => {
                        const selected = option.value === audioQuality;
                        return (
                            <Pressable
                                key={option.value}
                                style={[styles.row, index > 0 && styles.rowBorder]}
                                onPress={() => void setAudioQuality(option.value)}
                            >
                                <Text style={styles.rowLabel}>{option.label}</Text>
                                <View style={styles.rowRight}>
                                    <Text style={styles.rowDetail}>{option.detail}</Text>
                                    {selected && <Check size={20} color={theme.accent} strokeWidth={3} />}
                                </View>
                            </Pressable>
                        );
                    })}
                </View>
                <Text style={styles.footnote}>
                    Applies to songs you start next. If a song has no 320 kbps version, the next best quality is
                    used. Songs that fall back to YouTube Music stream at a fixed quality.
                </Text>
            </ScrollView>
        </SafeAreaView>
    );
};

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: COLORS.background },
    header: { paddingHorizontal: 12, paddingTop: 6 },
    backButton: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
    content: { paddingHorizontal: 20, paddingBottom: 40 },
    title: { color: COLORS.textPrimary, fontSize: 34, fontWeight: '800', letterSpacing: -0.5, marginBottom: 8 },
    sectionLabel: {
        color: COLORS.textSecondary,
        fontSize: 13,
        fontWeight: '600',
        letterSpacing: 0.5,
        marginTop: SPACING.lg,
        marginBottom: 8,
        marginLeft: 4,
    },
    card: { backgroundColor: COLORS.surface, borderRadius: BORDER_RADIUS.lg, overflow: 'hidden' },
    swatchRow: { flexDirection: 'row', justifyContent: 'space-between', padding: 16 },
    swatch: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
    swatchSelected: { borderWidth: 3, borderColor: 'rgba(255,255,255,0.9)' },
    row: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 16,
        height: 52,
    },
    rowBorder: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: COLORS.divider },
    rowLabel: { color: COLORS.textPrimary, fontSize: 16 },
    rowRight: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    rowDetail: { color: COLORS.textSecondary, fontSize: 15 },
    footnote: { color: COLORS.textSecondary, fontSize: 13, lineHeight: 18, marginTop: 10, marginLeft: 4 },
});

export default SettingsScreen;
