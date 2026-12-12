import React, { useCallback, useEffect, useState } from 'react';
import {
    ActivityIndicator,
    FlatList,
    RefreshControl,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { Settings } from 'lucide-react-native';
import MiniPlayer from '../components/player/MiniPlayer';
import TrackListItem from '../components/track/TrackListItem';
import { COLORS, SPACING } from '../config/theme';
import { useAudioPlayer } from '../hooks/useAudioPlayer';
import { providerRegistry } from '../providers/ProviderRegistry';
import { UnifiedTrack } from '../providers/types';

const HomeScreen = () => {
    const navigation = useNavigation<any>();
    const { currentTrack, playTrack } = useAudioPlayer();
    const [trending, setTrending] = useState<UnifiedTrack[]>([]);
    const [localTracks, setLocalTracks] = useState<UnifiedTrack[]>([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);

    const loadCatalog = useCallback(async () => {
        try {
            const [trendingRes, localRes] = await Promise.all([
                providerRegistry.getTrendingAll('all'),
                providerRegistry.getLocalTracks(),
            ]);
            setTrending(trendingRes);
            setLocalTracks(localRes);
        } catch (error) {
            console.warn('Failed to load home catalog:', error);
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, []);

    useEffect(() => {
        loadCatalog();
    }, [loadCatalog]);

    const onRefresh = () => {
        setRefreshing(true);
        loadCatalog();
    };

    const combinedTracks = [...trending, ...localTracks];

    return (
        <SafeAreaView style={styles.container} edges={['top']}>
            <View style={styles.header}>
                <View>
                    <Text style={styles.brand}>ATOMIC MUSIC</Text>
                    <Text style={styles.subtitle}>Pure AMOLED Audio</Text>
                </View>
                <TouchableOpacity onPress={() => navigation.navigate('Settings')}>
                    <Settings size={22} color={COLORS.primary} />
                </TouchableOpacity>
            </View>

            {loading ? (
                <View style={styles.center}>
                    <ActivityIndicator size="large" color={COLORS.primary} />
                </View>
            ) : (
                <FlatList
                    data={combinedTracks}
                    keyExtractor={(item) => item.id}
                    contentContainerStyle={styles.listContent}
                    refreshControl={
                        <RefreshControl
                            refreshing={refreshing}
                            onRefresh={onRefresh}
                            tintColor={COLORS.primary}
                        />
                    }
                    ListHeaderComponent={
                        <Text style={styles.sectionTitle}>
                            {trending.length > 0 ? 'Trending & Local' : 'Local Library'}
                        </Text>
                    }
                    ListEmptyComponent={
                        <View style={styles.emptyBox}>
                            <Text style={styles.emptyText}>
                                No tracks found yet. Pull to refresh or use Search.
                            </Text>
                        </View>
                    }
                    renderItem={({ item }) => (
                        <TrackListItem
                            track={item}
                            isActive={currentTrack?.id === item.id}
                            onPress={(track) => playTrack(track, combinedTracks)}
                        />
                    )}
                />
            )}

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
        paddingTop: SPACING.sm,
        paddingBottom: SPACING.md,
        borderBottomWidth: 1,
        borderBottomColor: COLORS.divider,
    },
    brand: {
        color: COLORS.primary,
        fontSize: 22,
        fontWeight: '800',
        letterSpacing: 1.5,
    },
    subtitle: {
        color: COLORS.textSecondary,
        fontSize: 12,
        marginTop: 2,
    },
    center: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
    },
    listContent: {
        padding: SPACING.md,
        paddingBottom: SPACING.xl,
    },
    sectionTitle: {
        color: COLORS.textPrimary,
        fontSize: 18,
        fontWeight: '700',
        marginBottom: SPACING.md,
    },
    emptyBox: {
        paddingVertical: SPACING.xl,
        alignItems: 'center',
    },
    emptyText: {
        color: COLORS.textSecondary,
        fontSize: 14,
        textAlign: 'center',
    },
});

export default HomeScreen;
