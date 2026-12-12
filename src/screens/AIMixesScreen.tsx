import React, { useCallback, useEffect, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    FlatList,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { Sparkles } from 'lucide-react-native';
import { buildListeningProfile, generateGeminiMixes } from '../api/gemini';
import MiniPlayer from '../components/player/MiniPlayer';
import { BORDER_RADIUS, COLORS, SPACING } from '../config/theme';
import {
    addTrackToPlaylist,
    createPlaylist,
    getPlaylists,
    PlaylistRecord,
} from '../db/queries/playlists';
import { providerRegistry } from '../providers/ProviderRegistry';
import { usePreferencesStore } from '../store/preferencesStore';

const AIMixesScreen = () => {
    const navigation = useNavigation<any>();
    const { geminiApiKey, loadPreferences, loaded } = usePreferencesStore();
    const [aiPlaylists, setAiPlaylists] = useState<PlaylistRecord[]>([]);
    const [generating, setGenerating] = useState(false);

    const loadAiPlaylists = useCallback(async () => {
        const all = await getPlaylists();
        setAiPlaylists(all.filter((p) => p.is_ai_generated === 1));
    }, []);

    useEffect(() => {
        if (!loaded) {
            loadPreferences();
        }
        loadAiPlaylists();
    }, [loaded, loadPreferences, loadAiPlaylists]);

    const handleGenerate = async () => {
        if (!geminiApiKey.trim()) {
            Alert.alert(
                'Gemini API Key Missing',
                'Please add your Google Gemini API key in Settings first.'
            );
            return;
        }

        setGenerating(true);
        try {
            const profile = await buildListeningProfile();
            const suggestions = await generateGeminiMixes(geminiApiKey, profile);

            for (const suggestion of suggestions) {
                const created = await createPlaylist(
                    suggestion.title,
                    suggestion.description,
                    true
                );
                for (const query of suggestion.searchQueries.slice(0, 4)) {
                    const matches = await providerRegistry.searchAll(query, 'all');
                    if (matches.length > 0) {
                        await addTrackToPlaylist(created.id, matches[0]);
                    }
                }
            }

            await loadAiPlaylists();
        } catch (error: any) {
            Alert.alert('AI Mix Error', error?.message || 'Failed to generate mixes.');
        } finally {
            setGenerating(false);
        }
    };

    return (
        <SafeAreaView style={styles.container} edges={['top']}>
            <View style={styles.header}>
                <Text style={styles.title}>AI Mixes</Text>
                <TouchableOpacity
                    style={styles.generateBtn}
                    onPress={handleGenerate}
                    disabled={generating}
                >
                    {generating ? (
                        <ActivityIndicator size="small" color={COLORS.background} />
                    ) : (
                        <>
                            <Sparkles size={16} color={COLORS.background} />
                            <Text style={styles.generateText}>Generate</Text>
                        </>
                    )}
                </TouchableOpacity>
            </View>

            <FlatList
                data={aiPlaylists}
                keyExtractor={(item) => item.id}
                contentContainerStyle={styles.listContent}
                ListEmptyComponent={
                    <View style={styles.emptyBox}>
                        <Sparkles size={36} color={COLORS.primary} />
                        <Text style={styles.emptyTitle}>Gemini Daily Mixes</Text>
                        <Text style={styles.emptyText}>
                            Tap Generate to create personalized playlists from your SQLite
                            listening profile.
                        </Text>
                    </View>
                }
                renderItem={({ item }) => (
                    <TouchableOpacity
                        style={styles.card}
                        onPress={() =>
                            navigation.navigate('PlaylistDetail', {
                                playlistId: item.id,
                                title: item.title,
                                description: item.description,
                            })
                        }
                    >
                        <Sparkles size={22} color={COLORS.accent} />
                        <View style={styles.cardInfo}>
                            <Text style={styles.cardTitle}>{item.title}</Text>
                            {item.description ? (
                                <Text style={styles.cardDesc} numberOfLines={2}>
                                    {item.description}
                                </Text>
                            ) : null}
                        </View>
                    </TouchableOpacity>
                )}
            />

            <MiniPlayer />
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
        justifyContent: 'space-between',
        paddingHorizontal: SPACING.md,
        paddingVertical: SPACING.md,
        borderBottomWidth: 1,
        borderBottomColor: COLORS.divider,
    },
    title: {
        color: COLORS.primary,
        fontSize: 22,
        fontWeight: '800',
    },
    generateBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: COLORS.primary,
        paddingHorizontal: SPACING.md,
        paddingVertical: 8,
        borderRadius: BORDER_RADIUS.round,
        gap: 6,
    },
    generateText: {
        color: COLORS.background,
        fontWeight: '700',
        fontSize: 13,
    },
    listContent: {
        padding: SPACING.md,
        paddingBottom: SPACING.xl,
    },
    emptyBox: {
        alignItems: 'center',
        paddingTop: SPACING.xl * 2,
        paddingHorizontal: SPACING.lg,
    },
    emptyTitle: {
        color: COLORS.textPrimary,
        fontSize: 18,
        fontWeight: '700',
        marginTop: SPACING.md,
        marginBottom: SPACING.xs,
    },
    emptyText: {
        color: COLORS.textSecondary,
        fontSize: 14,
        textAlign: 'center',
    },
    card: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: COLORS.surface,
        borderRadius: BORDER_RADIUS.md,
        borderWidth: 1,
        borderColor: COLORS.primary,
        padding: SPACING.md,
        marginBottom: SPACING.sm,
        gap: SPACING.md,
    },
    cardInfo: {
        flex: 1,
    },
    cardTitle: {
        color: COLORS.textPrimary,
        fontSize: 16,
        fontWeight: '700',
    },
    cardDesc: {
        color: COLORS.textSecondary,
        fontSize: 12,
        marginTop: 4,
    },
});

export default AIMixesScreen;
