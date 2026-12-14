import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
    ActivityIndicator,
    Platform,
    Pressable,
    RefreshControl,
    ScrollView,
    StatusBar,
    StyleSheet,
    Text,
    ToastAndroid,
    View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { Coffee, LucideIcon, Settings, Smile, Sparkles, Target, Zap } from 'lucide-react-native';
import { EditorialShelf, MoodCard, MoodShelf, Shelf, ShelfCard, StationShelf } from '../components/home/Shelf';
import { useTheme } from '../hooks/useTheme';
import { providerRegistry } from '../providers/ProviderRegistry';
import { UnifiedTrack } from '../providers/types';
import { playTrack } from '../services/AudioPlayerService';
import {
    EditorialPick,
    FeedAlbum,
    FeedShelf,
    HomeFeedData,
    PersonalFeed,
    buildPersonalFeed,
    fetchHomeFeed,
    loadCachedFeed,
} from '../services/HomeFeedService';
import { getRecentlyPlayed } from '../services/SmartMixService';
import { prefetchStreams } from '../services/StreamResolver';
import { useExtraPrefsStore } from '../store/extraPreferencesStore';

const MAX_TOP_PICKS = 8;
const MAX_STATIONS = 8;

const MOODS: { key: string; title: string; query: string; color: string; icon: LucideIcon }[] = [
    { key: 'focus', title: 'Focus', query: 'Focus Instrumental Study Music', color: '#0A84FF', icon: Target },
    { key: 'chill', title: 'Chill', query: 'Chill Lofi Vibes', color: '#30D158', icon: Coffee },
    { key: 'feelgood', title: 'Feel Good', query: 'Feel Good Happy Hits', color: '#FF9F0A', icon: Smile },
    { key: 'workout', title: 'Workout', query: 'Workout Gym Motivation Music', color: '#FF453A', icon: Zap },
    { key: 'party', title: 'Party', query: 'Party Dance Hits', color: '#BF5AF2', icon: Sparkles },
];

const toast = (message: string) => {
    if (Platform.OS === 'android') ToastAndroid.show(message, ToastAndroid.SHORT);
};

const shuffled = <T,>(list: T[]): T[] => {
    const out = [...list];
    for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
};

const primaryArtist = (artist: string) => (artist.split(/,|&| feat\.? /i)[0] ?? artist).trim();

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
    const [editorialPicks, setEditorialPicks] = useState<EditorialPick[]>([]);
    const [popularAlbums, setPopularAlbums] = useState<FeedAlbum[]>([]);
    const [shelves, setShelves] = useState<FeedShelf[]>([]);
    const [recent, setRecent] = useState<UnifiedTrack[]>([]);
    const [personal, setPersonal] = useState<PersonalFeed | null>(null);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [failed, setFailed] = useState(false);
    const [busyMood, setBusyMood] = useState<string | null>(null);
    const [busyStation, setBusyStation] = useState(false);
    const useHistory = useExtraPrefsStore((st) => st.useListeningHistory);
    const mounted = useRef(true);

    const applyFeed = (feed: HomeFeedData) => {
        setEditorialPicks(feed.topPicks ?? []);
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

    // Reshapes the Home screen from the listening history every time the tab gains focus.
    const loadPersonal = useCallback(async () => {
        if (!useHistory) {
            setRecent([]);
            setPersonal(null);
            return;
        }
        const recents = await getRecentlyPlayed(15);
        if (!mounted.current) return;
        setRecent(recents);
        try {
            const feed = await buildPersonalFeed();
            if (!mounted.current) return;
            setPersonal(feed);
            setRecent(feed.recent);
            const firstMix = feed.topPicks[0]?.tracks;
            if (firstMix?.length) prefetchStreams(firstMix.slice(0, 2));
        } catch (error) {
            console.warn('[home] personal feed failed:', error);
        }
    }, [useHistory]);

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

    const openTracks = (title: string, description: string, tracks: UnifiedTrack[]) =>
        navigation.navigate('PlaylistDetail', { title, description, tracks });

    const pickToCard = (p: EditorialPick): ShelfCard => ({
        key: p.id,
        eyebrow: p.eyebrow,
        title: p.title,
        subtitle: p.subtitle,
        artworkUrl: p.artworkUrl,
        gradient: p.gradient,
        onPress: () => {
            if (p.album) openAlbum(p.album);
            else if (p.track) void playTrack(p.track, p.tracks);
            else if (p.tracks?.length) openTracks(p.title, p.subtitle, p.tracks);
        },
    });

    // Personal picks first (Made for You / Replay / Because you listened to ...), editorial picks fill the rest.
    const topPickCards: ShelfCard[] = [...(personal?.topPicks ?? []), ...editorialPicks]
        .slice(0, MAX_TOP_PICKS)
        .map(pickToCard);

    const albumCards: ShelfCard[] = popularAlbums.map((a) => ({
        key: a.id,
        title: a.title,
        subtitle: a.artist,
        artworkUrl: a.artworkUrl,
        onPress: () => openAlbum(a),
    }));

    const trending = shelves.find((s) => s.id === 'trending');
    const playlistShelves = shelves.filter((s) => s.id !== 'trending' && s.tracks.length > 0);
    const playlistCards: ShelfCard[] = playlistShelves.map((s) => ({
        key: s.id,
        title: s.title,
        subtitle: `${s.tracks.length} songs`,
        artworkUrl: s.tracks.find((t) => t.artworkUrl)?.artworkUrl,
        onPress: () => openTracks(s.title, `${s.tracks.length} songs`, s.tracks),
    }));


    const openMood = async (mood: (typeof MOODS)[number]) => {
        if (busyMood) return;
        setBusyMood(mood.key);
        try {
            const tracks = await providerRegistry.search(mood.query);
            if (!mounted.current) return;
            if (tracks.length === 0) {
                toast(`No songs found for ${mood.title}`);
                return;
            }
            prefetchStreams(tracks.slice(0, 2));
            openTracks(mood.title, `${tracks.length} songs`, tracks);
        } catch (error) {
            console.warn('[home] mood failed:', error);
            toast("Couldn't load that mood. Check your connection.");
        } finally {
            if (mounted.current) setBusyMood(null);
        }
    };

    const moodCards: MoodCard[] = MOODS.map((m) => ({
        key: m.key,
        title: m.title,
        color: m.color,
        icon: m.icon,
        onPress: () => void openMood(m),
    }));

    // Top artists from the listening history seed the stations.
    const stationArtists = useMemo(() => {
        if (!useHistory) return [];
        const seen = new Set<string>();
        const stats = new Map<string, { count: number; first: number; artworkUrl?: string }>();
        let order = 0;
        for (const t of [...(personal?.recent ?? []), ...recent]) {
            if (seen.has(t.id)) continue;
            seen.add(t.id);
            const name = primaryArtist(t.artist);
            if (!name) continue;
            const entry = stats.get(name) ?? { count: 0, first: order++, artworkUrl: undefined };
            entry.count += 1;
            if (!entry.artworkUrl) entry.artworkUrl = t.artworkUrl;
            stats.set(name, entry);
        }
        return Array.from(stats.entries())
            .sort((a, b) => b[1].count - a[1].count || a[1].first - b[1].first)
            .slice(0, MAX_STATIONS)
            .map(([name, v]) => ({ name, artworkUrl: v.artworkUrl }));
    }, [personal, recent, useHistory]);

    const startStation = async (artist: string) => {
        if (busyStation) return;
        setBusyStation(true);
        try {
            const found = await providerRegistry.search(artist);
            const lower = artist.toLowerCase();
            const byArtist = found.filter((t) => t.artist.toLowerCase().includes(lower));
            const pool = shuffled(byArtist.length >= 5 ? byArtist : found);
            if (pool.length === 0) {
                toast(`Couldn't start ${artist} Station`);
                return;
            }
            await playTrack(pool[0], pool);
        } catch (error) {
            console.warn('[home] station failed:', error);
            toast(`Couldn't start ${artist} Station`);
        } finally {
            if (mounted.current) setBusyStation(false);
        }
    };

    const stationCards: ShelfCard[] = stationArtists.map((a) => ({
        key: `station:${a.name}`,
        title: a.name,
        subtitle: 'Station',
        artworkUrl: a.artworkUrl,
        onPress: () => void startStation(a.name),
    }));

    const empty = shelves.length === 0 && editorialPicks.length === 0 && !personal?.topPicks.length;

    return (
        <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]} edges={['top']}>
            <StatusBar barStyle={theme.statusBarStyle} />
            <ScrollView
                showsVerticalScrollIndicator={false}
                contentContainerStyle={styles.content}
                refreshControl={
                    <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.textSecondary} />
                }
            >
                <View style={styles.header}>
                    <Text style={[styles.title, { color: theme.textPrimary }]}>Home</Text>
                    <Pressable
                        style={[
                            styles.settingsButton,
                            { backgroundColor: theme.surface, borderColor: theme.divider },
                        ]}
                        onPress={() => navigation.navigate('Settings')}
                        hitSlop={8}
                    >
                        <Settings size={20} color={theme.textPrimary} />
                    </Pressable>
                </View>

                <EditorialShelf title="Top Picks for You" cards={topPickCards} />
                <Shelf
                    title="Recently Played"
                    cards={trackCards(recent, recent)}
                    onPressTitle={recent.length ? () => openTracks('Recently Played', 'Your listening history', recent) : undefined}
                />
                <MoodShelf title="Find Your Mood" moods={moodCards} busyKey={busyMood} />
                <StationShelf title="Stations for You" cards={stationCards} />
                {(personal?.because ?? []).map((b) => (
                    <Shelf
                        key={b.id}
                        title={b.title}
                        cards={trackCards(b.tracks, b.tracks)}
                        onPressTitle={() => openTracks(b.title, 'More like this', b.tracks)}
                    />
                ))}
                <Shelf title="Popular Albums" cards={albumCards} expandable />
                <Shelf
                    title="Featured Playlists"
                    cards={playlistCards}
                    onPressTitle={
                        playlistShelves[0]
                            ? () => openTracks(playlistShelves[0].title, `${playlistShelves[0].tracks.length} songs`, playlistShelves[0].tracks)
                            : undefined
                    }
                />
                {trending && (
                    <Shelf
                        title={trending.title}
                        cards={trackCards(trending.tracks, trending.tracks)}
                        onPressTitle={() => openTracks(trending.title, `${trending.tracks.length} songs`, trending.tracks)}
                    />
                )}

                {loading && empty && <ActivityIndicator style={styles.loader} color={theme.accent} />}
                {!loading && failed && empty && (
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
    title: { fontSize: 38, fontWeight: '900', letterSpacing: -1 },
    settingsButton: {
        width: 42,
        height: 42,
        borderRadius: 21,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: StyleSheet.hairlineWidth,
    },
    loader: { marginTop: 60 },
    message: { fontSize: 15, textAlign: 'center', marginTop: 60, paddingHorizontal: 40 },
});

export default HomeScreen;
