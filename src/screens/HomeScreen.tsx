import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
    ActivityIndicator,
    Pressable,
    RefreshControl,
    ScrollView,
    StatusBar,
    StyleSheet,
    Text,
    View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { Settings } from 'lucide-react-native';
import { EditorialShelf, MixShelf, Shelf, ShelfCard } from '../components/home/Shelf';
import { useTheme } from '../hooks/useTheme';
import { UnifiedTrack } from '../providers/types';
import { playTrack } from '../services/AudioPlayerService';
import {
    EditorialPick,
    FeedAlbum,
    FeedShelf,
    HomeFeedData,
    fetchHomeFeed,
    loadCachedFeed,
} from '../services/HomeFeedService';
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
    const theme = useTheme();
    const [topPicks, setTopPicks] = useState<EditorialPick[]>([]);
    const [popularAlbums, setPopularAlbums] = useState<FeedAlbum[]>([]);
    const [shelves, setShelves] = useState<FeedShelf[]>([]);
    const [recent, setRecent] = useState<UnifiedTrack[]>([]);
    const [localMixes, setLocalMixes] = useState<SmartMix[]>([]);
    const [discovery, setDiscovery] = useState<SmartMix | null>(null);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [failed, setFailed] = useState(false);
    const mounted = useRef(true);

    const applyFeed = (feed: HomeFeedData) => {
        setTopPicks(feed.topPicks ?? []);
        setPopularAlbums(feed.popularAlbums ?? []);
        setShelves(feed.shelves ?? []);
    };

    const loadFeed = useCallback(async () => {
        const fresh = await fetchHomeFeed();
        if (!mounted.current) return;
        if (fresh.shelves.length > 0 || fresh.popularAlbums.length > 0 || fresh.topPicks.length > 0) {
            applyFeed(fresh);
            setFailed(false);
            if (fresh.shelves[0]?.tracks.length) {
                prefetchStreams(fresh.shelves[0].tracks.slice(0, 3));
            }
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
                applyFeed(cached);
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

    const openAlbum = (album: FeedAlbum) =>
        navigation.navigate('PlaylistDetail', {
            title: album.title,
            description: album.artist,
            album,
        });

    const openMix = (mix: SmartMix) =>
        navigation.navigate('PlaylistDetail', {
            title: mix.title,
            description: mix.subtitle,
            tracks: mix.tracks,
        });

    const topPickCards: ShelfCard[] = topPicks.map((p) => ({
        key: p.id,
        eyebrow: p.eyebrow,
        title: p.title,
        subtitle: p.subtitle,
        artworkUrl: p.artworkUrl,
        onPress: () => {
            if (p.album) openAlbum(p.album);
            else if (p.track) void playTrack(p.track, p.tracks);
        },
    }));

    const albumCards: ShelfCard[] = popularAlbums.map((a) => ({
        key: a.id,
        title: a.title,
        subtitle: a.artist,
        artworkUrl: a.artworkUrl,
        onPress: () => openAlbum(a),
    }));

    const mixes = discovery ? [...localMixes, discovery] : localMixes;
    const mixCards: ShelfCard[] = mixes.map((m) => ({
        key: m.id,
        title: m.title,
        subtitle: m.subtitle,
        artworkUrl: m.artworkUrl,
        onPress: () => openMix(m),
    }));

    return (
        <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]} edges={['top']}>
            <StatusBar barStyle={theme.statusBarStyle} />
            <ScrollView
                showsVerticalScrollIndicator={false}
                contentContainerStyle={styles.content}
                refreshControl={
                    <RefreshControl
                        refreshing={refreshing}
                        onRefresh={onRefresh}
                        tintColor={theme.textSecondary}
                    />
                }
            >
                <View style={styles.header}>
                    <Text style={[styles.title, { color: theme.textPrimary }]}>Home</Text>
                    <Pressable
                        style={[styles.settingsButton, { backgroundColor: theme.surface }]}
                        onPress={() => navigation.navigate('Settings')}
                        hitSlop={8}
                    >
                        <Settings size={20} color={theme.textPrimary} />
                    </Pressable>
                </View>

                <EditorialShelf title="Top Picks for You" cards={topPickCards} />
                {recent.length > 0 && <Shelf title="Recently Played" cards={trackCards(recent, recent)} />}
                <MixShelf title="Made For You" cards={mixCards} />
                <Shelf title="Popular Albums" cards={albumCards} />
                {shelves.map((shelf) => (
                    <Shelf key={shelf.id} title={shelf.title} cards={trackCards(shelf.tracks, shelf.tracks)} />
                ))}

                {loading && shelves.length === 0 && topPicks.length === 0 && (
                    <ActivityIndicator style={styles.loader} color={theme.accent} />
                )}
                {!loading && failed && shelves.length === 0 && topPicks.length === 0 && (
                    <Text style={[styles.message, { color: theme.textSecondary }]}>
                        Couldn't reach the music services. Check your connection and pull down to retry.
                    </Text>
                )}
            </ScrollView>
        </SafeAreaView>
    );
};

const styles = StyleSheet.create({
    container: { flex: 1 },
    content: { paddingBottom: 36 },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 20,
        paddingTop: 12,
    },
    title: { fontSize: 34, fontWeight: '800', letterSpacing: -0.6 },
    settingsButton: {
        width: 38,
        height: 38,
        borderRadius: 19,
        alignItems: 'center',
        justifyContent: 'center',
    },
    loader: { marginTop: 60 },
    message: { fontSize: 15, textAlign: 'center', marginTop: 60, paddingHorizontal: 40 },
});

export default HomeScreen;
