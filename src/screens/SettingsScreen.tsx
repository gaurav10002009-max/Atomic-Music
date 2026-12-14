import React, { useCallback, useState } from 'react';
import {
    Alert,
    Platform,
    Pressable,
    ScrollView,
    StatusBar,
    StyleSheet,
    Switch,
    Text,
    ToastAndroid,
    View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { ArrowLeft, Check } from 'lucide-react-native';
import { ACCENT_OPTIONS, BORDER_RADIUS, SPACING, THEME_OPTIONS } from '../config/theme';
import { clearSearchHistory } from '../db/queries/searchHistory';
import { getOfflineTracks } from '../db/queries/tracks';
import { useTheme } from '../hooks/useTheme';
import { removeOfflineTrack } from '../services/DownloadService';
import * as StreamResolver from '../services/StreamResolver';
import { useExtraPrefsStore } from '../store/extraPreferencesStore';
import { AudioQuality, usePreferencesStore } from '../store/preferencesStore';
import { tapHaptic } from '../utils/haptics';

const QUALITY_OPTIONS: { value: AudioQuality; label: string; detail: string }[] = [
    { value: 'high', label: 'High', detail: '320 kbps' },
    { value: 'medium', label: 'Medium', detail: '128 kbps' },
    { value: 'low', label: 'Low', detail: '64 kbps' },
];

const toast = (message: string) => {
    if (Platform.OS === 'android') ToastAndroid.show(message, ToastAndroid.SHORT);
};

const SettingsScreen = () => {
    const navigation = useNavigation();
    const theme = useTheme();
    const audioQuality = usePreferencesStore((s) => s.audioQuality);
    const accentColor = usePreferencesStore((s) => s.accentColor);
    const themeMode = usePreferencesStore((s) => s.themeMode);
    const setAudioQuality = usePreferencesStore((s) => s.setAudioQuality);
    const setAccentColor = usePreferencesStore((s) => s.setAccentColor);
    const setThemeMode = usePreferencesStore((s) => s.setThemeMode);
    const autoplay = useExtraPrefsStore((s) => s.autoplay);
    const setAutoplay = useExtraPrefsStore((s) => s.setAutoplay);
    const useHistory = useExtraPrefsStore((s) => s.useListeningHistory);
    const setUseHistory = useExtraPrefsStore((s) => s.setUseListeningHistory);
    const [downloadCount, setDownloadCount] = useState(0);

    const loadDownloads = useCallback(async () => {
        try {
            setDownloadCount((await getOfflineTracks()).length);
        } catch {
            setDownloadCount(0);
        }
    }, []);

    useFocusEffect(
        useCallback(() => {
            void loadDownloads();
        }, [loadDownloads])
    );

    const confirm = (title: string, message: string, action: string, onConfirm: () => void) =>
        Alert.alert(title, message, [
            { text: 'Cancel', style: 'cancel' },
            { text: action, style: 'destructive', onPress: onConfirm },
        ]);

    const handleClearSearchHistory = () =>
        confirm('Clear Search History', 'Recent searches will be removed.', 'Clear', () => {
            void clearSearchHistory().then(() => toast('Search history cleared'));
        });

    const handleClearStreamCache = () =>
        confirm('Clear Stream Cache', 'Saved stream links will be re-resolved next time you play.', 'Clear', () => {
            const fn = (StreamResolver as any).clearStreamCache ?? (StreamResolver as any).clearStreamCaches;
            if (typeof fn === 'function') {
                void Promise.resolve(fn()).then(() => toast('Stream cache cleared'));
            } else {
                toast('Stream cache is not clearable in this build');
            }
        });

    const handleClearDownloads = () =>
        confirm(
            'Clear Downloads',
            `Remove ${downloadCount} downloaded ${downloadCount === 1 ? 'song' : 'songs'} from this device?`,
            'Remove',
            () => {
                void (async () => {
                    const tracks = await getOfflineTracks();
                    for (const t of tracks) {
                        try {
                            await removeOfflineTrack(t);
                        } catch (error) {
                            console.warn('Failed to remove download:', error);
                        }
                    }
                    await loadDownloads();
                    toast('Downloads removed');
                })();
            }
        );

    const divider = { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.divider };
    const switchProps = {
        trackColor: { false: theme.surfaceElevated, true: theme.accent },
        thumbColor: '#FFFFFF',
    };

    return (
        <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]} edges={['top']}>
            <StatusBar barStyle={theme.statusBarStyle} />
            <View style={styles.header}>
                <Pressable onPress={() => navigation.goBack()} style={styles.backButton} hitSlop={8}>
                    <ArrowLeft size={24} color={theme.accent} />
                </Pressable>
            </View>
            <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
                <Text style={[styles.title, { color: theme.textPrimary }]}>Settings</Text>

                {/* Audio */}
                <Text style={[styles.sectionLabel, { color: theme.textSecondary }]}>AUDIO</Text>
                <View style={[styles.card, { backgroundColor: theme.surface }]}>
                    {QUALITY_OPTIONS.map((option, index) => {
                        const selected = option.value === audioQuality;
                        return (
                            <Pressable
                                key={option.value}
                                style={[styles.row, index > 0 && divider]}
                                onPress={() => void setAudioQuality(option.value)}
                            >
                                <Text style={[styles.rowLabel, { color: theme.textPrimary }]}>{option.label}</Text>
                                <View style={styles.rowRight}>
                                    <Text style={[styles.rowDetail, { color: theme.textSecondary }]}>{option.detail}</Text>
                                    {selected && <Check size={20} color={theme.accent} strokeWidth={3} />}
                                </View>
                            </Pressable>
                        );
                    })}
                    <View style={[styles.row, divider]}>
                        <Text style={[styles.rowLabel, { color: theme.textPrimary }]}>Autoplay</Text>
                        <Switch
                            value={autoplay}
                            onValueChange={(next) => {
                                tapHaptic();
                                setAutoplay(next); // same persisted flag as the ∞ pill in the player queue
                            }}
                            {...switchProps}
                        />
                    </View>
                </View>
                <Text style={[styles.footnote, { color: theme.textSecondary }]}>
                    Quality applies to songs you start next; if a song has no 320 kbps version the next best is used.
                    Autoplay keeps similar music playing when your queue ends; when it is off, playback stops after the
                    last song in your queue.
                </Text>

                {/* Appearance */}
                <Text style={[styles.sectionLabel, { color: theme.textSecondary }]}>APPEARANCE</Text>
                <View style={[styles.card, { backgroundColor: theme.surface }]}>
                    {THEME_OPTIONS.map((option, index) => {
                        const selected = option.value === themeMode;
                        return (
                            <Pressable
                                key={option.value}
                                style={[styles.row, index > 0 && divider]}
                                onPress={() => void setThemeMode(option.value)}
                            >
                                <View style={styles.themeLeft}>
                                    <View
                                        style={[
                                            styles.themePreview,
                                            { backgroundColor: option.swatch, borderColor: theme.divider },
                                        ]}
                                    />
                                    <Text style={[styles.rowLabel, { color: theme.textPrimary }]}>{option.label}</Text>
                                </View>
                                <View style={styles.rowRight}>
                                    <Text style={[styles.rowDetail, { color: theme.textSecondary }]}>{option.detail}</Text>
                                    {selected && <Check size={20} color={theme.accent} strokeWidth={3} />}
                                </View>
                            </Pressable>
                        );
                    })}
                    <View style={[styles.swatchRow, divider]}>
                        {ACCENT_OPTIONS.map((option) => {
                            const selected = option.color === accentColor;
                            return (
                                <Pressable
                                    key={option.color}
                                    onPress={() => void setAccentColor(option.color)}
                                    style={[
                                        styles.swatch,
                                        { backgroundColor: option.color },
                                        selected && { borderWidth: 3, borderColor: theme.textPrimary },
                                    ]}
                                    accessibilityLabel={option.name}
                                >
                                    {selected && <Check size={20} color="#FFFFFF" strokeWidth={3} />}
                                </Pressable>
                            );
                        })}
                    </View>
                </View>

                {/* Listening & Privacy */}
                <Text style={[styles.sectionLabel, { color: theme.textSecondary }]}>LISTENING & PRIVACY</Text>
                <View style={[styles.card, { backgroundColor: theme.surface }]}>
                    <View style={styles.row}>
                        <Text style={[styles.rowLabel, { color: theme.textPrimary }]}>Use Listening History</Text>
                        <Switch value={useHistory} onValueChange={setUseHistory} {...switchProps} />
                    </View>
                    <Pressable style={[styles.row, divider]} onPress={handleClearSearchHistory}>
                        <Text style={[styles.rowLabel, { color: theme.error }]}>Clear Search History</Text>
                    </Pressable>
                    <Pressable style={[styles.row, divider]} onPress={handleClearStreamCache}>
                        <Text style={[styles.rowLabel, { color: theme.error }]}>Clear Stream Cache</Text>
                    </Pressable>
                </View>
                <Text style={[styles.footnote, { color: theme.textSecondary }]}>
                    Listening history shapes Made For You, Recently Played and Stations for You on Home.
                </Text>

                {/* Storage */}
                <Text style={[styles.sectionLabel, { color: theme.textSecondary }]}>STORAGE</Text>
                <View style={[styles.card, { backgroundColor: theme.surface }]}>
                    <View style={styles.row}>
                        <Text style={[styles.rowLabel, { color: theme.textPrimary }]}>Downloaded Songs</Text>
                        <Text style={[styles.rowDetail, { color: theme.textSecondary }]}>{downloadCount}</Text>
                    </View>
                    <Pressable
                        style={[styles.row, divider, downloadCount === 0 && { opacity: 0.4 }]}
                        disabled={downloadCount === 0}
                        onPress={handleClearDownloads}
                    >
                        <Text style={[styles.rowLabel, { color: theme.error }]}>Clear Downloads</Text>
                    </Pressable>
                </View>
            </ScrollView>
        </SafeAreaView>
    );
};

const styles = StyleSheet.create({
    container: { flex: 1 },
    header: { paddingHorizontal: 12, paddingTop: 6 },
    backButton: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
    content: { paddingHorizontal: 20, paddingBottom: 48 },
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
    themePreview: { width: 24, height: 24, borderRadius: 12, borderWidth: 1 },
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
