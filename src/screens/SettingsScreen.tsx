import React, { useEffect, useState } from 'react';
import {
    Alert,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { ArrowLeft, Trash2 } from 'lucide-react-native';
import { BORDER_RADIUS, COLORS, SPACING } from '../config/theme';
import { providerRegistry } from '../providers/ProviderRegistry';
import {
    clearOfflineCache,
    getOfflineCacheStats,
} from '../services/DownloadService';
import { AudioQuality, usePreferencesStore } from '../store/preferencesStore';

const QUALITIES: { label: string; value: AudioQuality }[] = [
    { label: 'High', value: 'high' },
    { label: 'Medium', value: 'medium' },
    { label: 'Low', value: 'low' },
];

const ACCENTS = [
    { label: 'Classic Gold', color: '#D4AF37' },
    { label: 'Bright Gold', color: '#F5C518' },
    { label: 'Rose Gold', color: '#E0BFB8' },
];

const SettingsScreen = () => {
    const navigation = useNavigation();
    const {
        geminiApiKey,
        customEndpointUrl,
        audioQuality,
        accentColor,
        loaded,
        loadPreferences,
        setGeminiApiKey,
        setCustomEndpointUrl,
        setAudioQuality,
        setAccentColor,
    } = usePreferencesStore();

    const [apiKeyInput, setApiKeyInput] = useState(geminiApiKey);
    const [endpointInput, setEndpointInput] = useState(customEndpointUrl);
    const [cacheStats, setCacheStats] = useState({ fileCount: 0, totalBytes: 0 });

    const refreshCacheStats = async () => {
        try {
            const stats = await getOfflineCacheStats();
            setCacheStats(stats);
        } catch {
            // ignore
        }
    };

    useEffect(() => {
        if (!loaded) {
            loadPreferences();
        }
        refreshCacheStats();
    }, [loaded, loadPreferences]);

    useEffect(() => {
        setApiKeyInput(geminiApiKey);
        setEndpointInput(customEndpointUrl);
    }, [geminiApiKey, customEndpointUrl]);

    const handleSaveKeys = async () => {
        await setGeminiApiKey(apiKeyInput.trim());
        await setCustomEndpointUrl(endpointInput.trim());
        providerRegistry.custom.setEndpointUrl(endpointInput.trim() || null);
        Alert.alert('Saved', 'API & provider settings updated.');
    };

    const handleClearCache = async () => {
        await clearOfflineCache();
        await refreshCacheStats();
        Alert.alert('Cleared', 'Offline audio cache has been cleared.');
    };

    const cacheMb = (cacheStats.totalBytes / (1024 * 1024)).toFixed(2);

    return (
        <SafeAreaView style={styles.container} edges={['top']}>
            <View style={styles.header}>
                <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
                    <ArrowLeft size={24} color={COLORS.textPrimary} />
                </TouchableOpacity>
                <Text style={styles.headerTitle}>Settings</Text>
            </View>

            <ScrollView contentContainerStyle={styles.content}>
                <Text style={styles.sectionTitle}>Google Gemini AI</Text>
                <TextInput
                    style={styles.input}
                    placeholder="Enter Gemini API Key"
                    placeholderTextColor={COLORS.textSecondary}
                    value={apiKeyInput}
                    onChangeText={setApiKeyInput}
                    secureTextEntry
                />

                <Text style={styles.sectionTitle}>Custom Regional Provider URL</Text>
                <TextInput
                    style={styles.input}
                    placeholder="https://your-regional-api.example.com"
                    placeholderTextColor={COLORS.textSecondary}
                    value={endpointInput}
                    onChangeText={setEndpointInput}
                    autoCapitalize="none"
                />

                <TouchableOpacity style={styles.saveBtn} onPress={handleSaveKeys}>
                    <Text style={styles.saveBtnText}>Save API Settings</Text>
                </TouchableOpacity>

                <Text style={styles.sectionTitle}>Audio Quality</Text>
                <View style={styles.row}>
                    {QUALITIES.map((q) => {
                        const active = audioQuality === q.value;
                        return (
                            <TouchableOpacity
                                key={q.value}
                                style={[styles.chip, active && styles.activeChip]}
                                onPress={() => setAudioQuality(q.value)}
                            >
                                <Text style={[styles.chipText, active && styles.activeChipText]}>
                                    {q.label}
                                </Text>
                            </TouchableOpacity>
                        );
                    })}
                </View>

                <Text style={styles.sectionTitle}>Theme Accent</Text>
                <View style={styles.row}>
                    {ACCENTS.map((acc) => {
                        const active = accentColor === acc.color;
                        return (
                            <TouchableOpacity
                                key={acc.color}
                                style={[
                                    styles.chip,
                                    active && { borderColor: acc.color, backgroundColor: COLORS.transparentGold },
                                ]}
                                onPress={() => setAccentColor(acc.color)}
                            >
                                <View style={[styles.colorDot, { backgroundColor: acc.color }]} />
                                <Text style={[styles.chipText, active && styles.activeChipText]}>
                                    {acc.label}
                                </Text>
                            </TouchableOpacity>
                        );
                    })}
                </View>

                <Text style={styles.sectionTitle}>Offline Cache Manager</Text>
                <View style={styles.cacheBox}>
                    <Text style={styles.cacheText}>
                        {cacheStats.fileCount} cached tracks • {cacheMb} MB
                    </Text>
                    <TouchableOpacity style={styles.clearBtn} onPress={handleClearCache}>
                        <Trash2 size={16} color={COLORS.error} />
                        <Text style={styles.clearText}>Clear</Text>
                    </TouchableOpacity>
                </View>
            </ScrollView>
        </SafeAreaView>
    );
};

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: COLORS.background,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: SPACING.md,
        paddingVertical: SPACING.md,
        borderBottomWidth: 1,
        borderBottomColor: COLORS.divider,
    },
    backBtn: {
        marginRight: SPACING.md,
    },
    headerTitle: {
        color: COLORS.primary,
        fontSize: 20,
        fontWeight: '700',
    },
    content: {
        padding: SPACING.md,
        paddingBottom: SPACING.xl * 2,
    },
    sectionTitle: {
        color: COLORS.textPrimary,
        fontSize: 14,
        fontWeight: '700',
        marginTop: SPACING.md,
        marginBottom: SPACING.sm,
    },
    input: {
        backgroundColor: COLORS.surface,
        borderRadius: BORDER_RADIUS.md,
        borderWidth: 1,
        borderColor: COLORS.divider,
        color: COLORS.textPrimary,
        paddingHorizontal: SPACING.md,
        height: 46,
    },
    saveBtn: {
        backgroundColor: COLORS.primary,
        borderRadius: BORDER_RADIUS.md,
        paddingVertical: 12,
        alignItems: 'center',
        marginTop: SPACING.md,
    },
    saveBtnText: {
        color: COLORS.background,
        fontWeight: '700',
        fontSize: 14,
    },
    row: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: SPACING.sm,
    },
    chip: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingHorizontal: SPACING.md,
        paddingVertical: 8,
        borderRadius: BORDER_RADIUS.round,
        backgroundColor: COLORS.surface,
        borderWidth: 1,
        borderColor: COLORS.divider,
    },
    activeChip: {
        backgroundColor: COLORS.transparentGold,
        borderColor: COLORS.primary,
    },
    chipText: {
        color: COLORS.textSecondary,
        fontSize: 13,
        fontWeight: '600',
    },
    activeChipText: {
        color: COLORS.accent,
    },
    colorDot: {
        width: 10,
        height: 10,
        borderRadius: 5,
    },
    cacheBox: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: COLORS.surface,
        borderRadius: BORDER_RADIUS.md,
        borderWidth: 1,
        borderColor: COLORS.divider,
        padding: SPACING.md,
    },
    cacheText: {
        color: COLORS.textSecondary,
        fontSize: 14,
    },
    clearBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
    },
    clearText: {
        color: COLORS.error,
        fontWeight: '600',
        fontSize: 13,
    },
});

export default SettingsScreen;
