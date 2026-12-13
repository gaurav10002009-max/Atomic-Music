import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { Settings } from 'lucide-react-native';
import { MixShelf, Shelf, ShelfCard } from '../components/home/Shelf';
import { COLORS } from '../config/theme';
import { UnifiedTrack } from '../providers/types';
import { playTrack } from '../services/AudioPlayerService';
import { FeedShelf, fetchHomeFeed, loadCachedFeed } from '../services/HomeFeedService';
import { SmartMix, buildDiscoveryMix, buildLocalMixes, getRecentlyPlayed } from '../services/SmartMixService';
import { prefetchStreams } from '../services/StreamResolver';

const trackCards = (tracks: UnifiedTrack[], list: UnifiedTrack[]): ShelfCard[] =>
    tracks.map((t) => ({
        key: t.id,
        title: t.title,
        subtitle: t.artist,
        artworkUrl: t.artworkUrl,
        onPress: () => void playTrack(t, list),
    }));

const HomeScreen = () => {
    const navigation = useNavigation<any>();
    const [shelves, setShelves] = useState<FeedShelf[]>([]);
    const [recent, setRecent] = useState<UnifiedTrack[]>([]);
    const [localMixes, setLocalMixes] = useState<SmartMix[]>([]);
    const [discovery, setDiscovery] = useState<SmartMix | null>(null);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [failed, setFailed] = useState(false);
    const mounted = useRef(true);

    const loadFeed = useCallback(async () => {
        const fresh = await fetchHomeFeed();
        if (!mounted.current) return;
        if (fresh.length > 0) {
            setShelves(fresh);
            setFailed(false);
            prefetchStreams(fresh[0].tracks.slice(0, 3));
        } else {
            setFailed(true);
        }
    }, []);

    const loadPersonal = useCallback(async () => {
        const [recents, mixes] = await Promise.all([getRecentlyPlayed(12), buildLocalMixes()]);
        if (!mounted.current) return;
        setRecent(recents);
        setLocalMixes(mixes);
        const disc = await buildDiscoveryMix();
        if (mounted.current) setDiscovery(disc);
    }, []);

    useEffect(() => {
        mounted.current = true;
        (async () => {
            const cached = await loadCachedFeed();
            if (cached && mounted.current) {
                setShelves(cached);
                setLoading(false);
            }
            try {
                await loadFeed();
            } finally {
                if (mounted.current) setLoading(false);
            }
        })();
        return () => {
            mounted.current = false;
        };
    }, [loadFeed]);

    // Refresh recents + mixes whenever the tab regains focus (e.g. after listening).
    useFocusEffect(
        useCallback(() => {
            void loadPersonal();
        }, [loadPersonal])
    );

    const onRefresh = async () => {
        setRefreshing(true);
        try {
            await Promise.all([loadFeed(), loadPersonal()]);
        } finally {
            setRefreshing(false);
        }
    };

    const openMix = (mix: SmartMix) =>
        navigation.navigate('PlaylistDetail', {
            title: mix.title,
            description: mix.subtitle,
            tracks: mix.tracks,
        });

    const mixes = discovery ? [...localMixes, discovery] : localMixes;
    const mixCards: ShelfCard[] = mixes.map((m) => ({
        key: m.id,
        title: m.title,
        subtitle: m.subtitle,
        artworkUrl: m.artworkUrl,
        onPress: () => openMix(m),
    }));

    return (
        <SafeAreaView style={styles.container} edges={['top']}>
            <ScrollView
                showsVerticalScrollIndicator={false}
                contentContainerStyle={styles.content}
                refreshControl={
                    <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={COLORS.textSecondary} />
                }
            >
                <View style={styles.header}>
                    <Text style={styles.title}>Listen Now</Text>
                    <Pressable style={styles.settingsButton} onPress={() => navigation.navigate('Settings')} hitSlop={8}>
                        <Settings size={20} color={COLORS.textPrimary} />
                    </Pressable>
                </View>

                {recent.length > 0 && <Shelf title="Recently Played" cards={trackCards(recent, recent)} />}
                <MixShelf title="Made For You" cards={mixCards} />
                {shelves.map((shelf) => (
                    <Shelf key={shelf.id} title={shelf.title} cards={trackCards(shelf.tracks, shelf.tracks)} />
                ))}

                {loading && shelves.length === 0 && (
                    <ActivityIndicator style={styles.loader} color={COLORS.textSecondary} />
                )}
                {!loading && failed && shelves.length === 0 && (
                    <Text style={styles.message}>
                        Couldn't reach the music services. Check your connection and pull down to retry.
                    </Text>
                )}
            </ScrollView>
        </SafeAreaView>
    );
};

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: COLORS.background },
    content: { paddingBottom: 32 },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 20,
        paddingTop: 12,
    },
    title: { color: COLORS.textPrimary, fontSize: 34, fontWeight: '800', letterSpacing: -0.5 },
    settingsButton: {
        width: 38,
        height: 38,
        borderRadius: 19,
        backgroundColor: COLORS.surface,
        alignItems: 'center',
        justifyContent: 'center',
    },
    loader: { marginTop: 60 },
    message: { color: COLORS.textSecondary, fontSize: 15, textAlign: 'center', marginTop: 60, paddingHorizontal: 40 },
});

export default HomeScreen;
