import React, { useCallback, useMemo, useState } from 'react';
import {
    BackHandler,
    FlatList,
    Image,
    Pressable,
    ScrollView,
    StatusBar,
    StyleSheet,
    Text,
    TextInput,
    View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import {
    ArrowLeft,
    ChevronRight,
    Disc3,
    Download,
    ListMusic,
    Mic2,
    Music,
    Music2,
    Play,
    Plus,
    Shuffle,
    X,
} from 'lucide-react-native';
import TrackRow from '../components/track/TrackRow';
import { useTrackActionSheet } from '../components/track/TrackActionSheet';
import { BORDER_RADIUS, SPACING } from '../config/theme';
import { getSavedAlbums, getSavedAlbumTracks, SavedAlbumRecord } from '../db/queries/albums';
import {
    createPlaylist,
    getFavorites,
    getPlaylists,
    getPlaylistTracks,
    PlaylistRecord,
} from '../db/queries/playlists';
import { getOfflineTracks } from '../db/queries/tracks';
import { useTheme } from '../hooks/useTheme';
import { UnifiedTrack } from '../providers/types';
import { playTrack } from '../services/AudioPlayerService';
import { removeOfflineTrack } from '../services/DownloadService';
import { FeedAlbum } from '../services/HomeFeedService';
import { usePlayerStore } from '../store/playerStore';

type LibraryTab = 'playlists' | 'artists' | 'albums' | 'songs' | 'downloaded';

const CATEGORIES: { key: LibraryTab; label: string; icon: React.ComponentType<{ size?: number; color?: string }> }[] = [
    { key: 'playlists', label: 'Playlists', icon: ListMusic },
    { key: 'artists', label: 'Artists', icon: Mic2 },
    { key: 'albums', label: 'Albums', icon: Disc3 },
    { key: 'songs', label: 'Songs', icon: Music2 },
    { key: 'downloaded', label: 'Downloaded', icon: Download },
];

interface RecentItem {
    key: string;
    kind: 'album' | 'playlist' | 'song';
    title: string;
    subtitle: string;
    artworkUrl?: string;
    order: number;
    onPress: () => void;
}

const stamp = (x: any): number => {
    const v = x?.createdAt ?? x?.savedAt ?? x?.addedAt ?? x?.created_at ?? x?.updatedAt ?? 0;
    const n = typeof v === 'number' ? v : Date.parse(String(v));
    return Number.isFinite(n) ? n : 0;
};

const shuffleList = <T,>(list: T[]): T[] => {
    const out = [...list];
    for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
};

const LibraryScreen = () => {
    const navigation = useNavigation<any>();
    const theme = useTheme();
    const currentId = usePlayerStore((s) => s.currentTrack?.id);
    const { openSheet, sheet } = useTrackActionSheet();

    const [section, setSection] = useState<LibraryTab | null>(null);
    const [favorites, setFavorites] = useState<UnifiedTrack[]>([]);
    const [playlists, setPlaylists] = useState<PlaylistRecord[]>([]);
    const [savedAlbums, setSavedAlbums] = useState<SavedAlbumRecord[]>([]);
    const [downloaded, setDownloaded] = useState<UnifiedTrack[]>([]);
    const [creating, setCreating] = useState(false);
    const [newPlaylistName, setNewPlaylistName] = useState('');

    const loadLibrary = useCallback(async () => {
        try {
            const [favs, pls, albs, offlines] = await Promise.all([
                getFavorites(),
                getPlaylists(),
                getSavedAlbums(),
                getOfflineTracks(),
            ]);
            setFavorites(favs);
            setPlaylists(pls);
            setSavedAlbums(albs);
            setDownloaded(offlines);
        } catch (error) {
            console.warn('Failed to load library:', error);
        }
    }, []);

    useFocusEffect(
        useCallback(() => {
            void loadLibrary();
        }, [loadLibrary])
    );

    // Android back returns from a category to the category list first.
    useFocusEffect(
        useCallback(() => {
            const sub = BackHandler.addEventListener('hardwareBackPress', () => {
                if (section) {
                    setSection(null);
                    return true;
                }
                return false;
            });
            return () => sub.remove();
        }, [section])
    );

    const artists = useMemo(() => {
        const map = new Map<string, UnifiedTrack[]>();
        const seenTrackIds = new Set<string>();
        for (const t of [...favorites, ...downloaded]) {
            if (seenTrackIds.has(t.id)) continue;
            seenTrackIds.add(t.id);
            const primary = (t.artist.split(',')[0] ?? t.artist).trim();
            if (!primary) continue;
            const list = map.get(primary) ?? [];
            list.push(t);
            map.set(primary, list);
        }
        return Array.from(map.entries())
            .map(([name, tracks]) => ({ name, tracks, artworkUrl: tracks[0]?.artworkUrl }))
            .sort((a, b) => a.name.localeCompare(b.name));
    }, [favorites, downloaded]);

    const counts: Record<LibraryTab, number> = {
        playlists: playlists.length,
        artists: artists.length,
        albums: savedAlbums.length,
        songs: favorites.length,
        downloaded: downloaded.length,
    };

    const handleCreatePlaylist = async () => {
        const trimmed = newPlaylistName.trim();
        if (!trimmed) return;
        await createPlaylist(trimmed);
        setNewPlaylistName('');
        setCreating(false);
        await loadLibrary();
    };

    const handleRemoveDownload = async (track: UnifiedTrack) => {
        await removeOfflineTrack(track);
        setDownloaded((prev) => prev.filter((t) => t.id !== track.id));
    };

    const albumFromRecord = (item: SavedAlbumRecord): FeedAlbum => ({
        id: item.id,
        providerId: item.providerId,
        providerAlbumId: item.providerAlbumId,
        title: item.title,
        artist: item.artist,
        artworkUrl: item.artworkUrl,
        year: item.year,
    });

    const openSavedAlbum = (item: SavedAlbumRecord) =>
        navigation.navigate('PlaylistDetail', {
            title: item.title,
            description: item.artist,
            album: albumFromRecord(item),
        });

    const openPlaylist = (item: PlaylistRecord) =>
        navigation.navigate('PlaylistDetail', {
            playlistId: item.id,
            title: item.title,
            description: item.description,
        });

    const openArtist = (item: { name: string; tracks: UnifiedTrack[] }) =>
        navigation.navigate('PlaylistDetail', {
            title: item.name,
            description: `${item.tracks.length} ${item.tracks.length === 1 ? 'song' : 'songs'} in Library`,
            tracks: item.tracks,
        });

    // Recently Added: newest saved albums, playlists and favorited songs, interleaved.
    const recentlyAdded = useMemo<RecentItem[]>(() => {
        const sortNewest = <T,>(list: T[]) =>
            list.some((x) => stamp(x) > 0) ? [...list].sort((a, b) => stamp(b) - stamp(a)) : list;
        const albumItems: RecentItem[] = sortNewest(savedAlbums).map((a, i) => ({
            key: `album:${a.id}`,
            kind: 'album',
            title: a.title,
            subtitle: `Album · ${a.artist}`,
            artworkUrl: a.artworkUrl,
            order: i,
            onPress: () => openSavedAlbum(a),
        }));
        const playlistItems: RecentItem[] = sortNewest(playlists).map((p, i) => ({
            key: `playlist:${p.id}`,
            kind: 'playlist',
            title: p.title,
            subtitle: 'Playlist',
            artworkUrl: (p as any).artworkUrl,
            order: i,
            onPress: () => openPlaylist(p),
        }));
        const songItems: RecentItem[] = sortNewest(favorites).map((t, i) => ({
            key: `song:${t.id}`,
            kind: 'song',
            title: t.title,
            subtitle: `Song · ${t.artist}`,
            artworkUrl: t.artworkUrl,
            order: i,
            onPress: () => void playTrack(t, favorites),
        }));
        const lists = [albumItems, playlistItems, songItems];
        const merged: RecentItem[] = [];
        const longest = Math.max(...lists.map((l) => l.length));
        for (let i = 0; i < longest && merged.length < 12; i++) {
            for (const l of lists) if (l[i] && merged.length < 12) merged.push(l[i]);
        }
        return merged;
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [savedAlbums, playlists, favorites]);

    const collectTracks = async (tab: LibraryTab): Promise<UnifiedTrack[]> => {
        switch (tab) {
            case 'songs':
                return favorites;
            case 'downloaded':
                return downloaded;
            case 'artists':
                return artists.flatMap((a) => a.tracks);
            case 'albums':
                return (await Promise.all(savedAlbums.map((a) => getSavedAlbumTracks(a.id).catch(() => [])))).flat();
            case 'playlists':
                return (await Promise.all(playlists.map((p) => getPlaylistTracks(p.id).catch(() => [])))).flat();
        }
    };

    const playSection = async (shuffle: boolean) => {
        if (!section) return;
        const all = await collectTracks(section);
        const seen = new Set<string>();
        const unique = all.filter((t) => (seen.has(t.id) ? false : (seen.add(t.id), true)));
        if (unique.length === 0) return;
        const queue = shuffle ? shuffleList(unique) : unique;
        void playTrack(queue[0], queue);
    };

    const createRow = creating ? (
        <View style={styles.createRow}>
            <TextInput
                style={[styles.input, { backgroundColor: theme.surface, color: theme.textPrimary }]}
                placeholder="New playlist name"
                placeholderTextColor={theme.textSecondary}
                value={newPlaylistName}
                onChangeText={setNewPlaylistName}
                onSubmitEditing={handleCreatePlaylist}
                autoFocus
                selectionColor={theme.accent}
            />
            <Pressable style={[styles.createButton, { backgroundColor: theme.accent }]} onPress={handleCreatePlaylist}>
                <Plus size={20} color="#FFFFFF" />
            </Pressable>
            <Pressable
                style={[styles.createButton, { backgroundColor: theme.surface }]}
                onPress={() => {
                    setCreating(false);
                    setNewPlaylistName('');
                }}
            >
                <X size={20} color={theme.textSecondary} />
            </Pressable>
        </View>
    ) : null;

    const plusButton = (
        <Pressable
            style={[styles.plusButton, { backgroundColor: theme.surface, borderColor: theme.divider }]}
            onPress={() => setCreating((v) => !v)}
            hitSlop={8}
            accessibilityLabel="New playlist"
        >
            <Plus size={22} color={theme.accent} />
        </Pressable>
    );

    const emptyText = (text: string) => (
        <Text style={[styles.emptyText, { color: theme.textSecondary }]}>{text}</Text>
    );

    // ---------- Category detail view ----------
    if (section) {
        const category = CATEGORIES.find((c) => c.key === section)!;
        const isEmpty = counts[section] === 0;
        return (
            <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]} edges={['top']}>
                <StatusBar barStyle={theme.statusBarStyle} />
                <View style={styles.detailBar}>
                    <Pressable onPress={() => setSection(null)} style={styles.backBtn} hitSlop={8}>
                        <ArrowLeft size={24} color={theme.accent} />
                    </Pressable>
                    {section === 'playlists' ? plusButton : <View style={styles.backBtn} />}
                </View>
                <Text style={[styles.title, { color: theme.textPrimary }]}>{category.label}</Text>
                {section === 'playlists' ? createRow : null}

                <View style={styles.pillRow}>
                    {[
                        { label: 'Play', icon: Play, shuffle: false },
                        { label: 'Shuffle', icon: Shuffle, shuffle: true },
                    ].map(({ label, icon: Icon, shuffle }) => (
                        <Pressable
                            key={label}
                            disabled={isEmpty}
                            style={[styles.pill, { backgroundColor: theme.surface, opacity: isEmpty ? 0.4 : 1 }]}
                            onPress={() => void playSection(shuffle)}
                        >
                            <Icon size={18} color={theme.accent} fill={shuffle ? 'transparent' : theme.accent} />
                            <Text style={[styles.pillText, { color: theme.accent }]}>{label}</Text>
                        </Pressable>
                    ))}
                </View>

                {section === 'playlists' && (
                    <FlatList
                        key="playlists"
                        data={playlists}
                        keyExtractor={(item) => item.id}
                        contentContainerStyle={styles.listContent}
                        ListEmptyComponent={emptyText('No playlists yet. Tap + to create one.')}
                        renderItem={({ item }) => (
                            <Pressable
                                style={[styles.row, { borderBottomColor: theme.divider }]}
                                onPress={() => openPlaylist(item)}
                            >
                                <View style={[styles.rowIcon, { backgroundColor: theme.surface }]}>
                                    <ListMusic size={22} color={theme.accent} />
                                </View>
                                <View style={{ flex: 1 }}>
                                    <Text style={[styles.rowTitle, { color: theme.textPrimary }]} numberOfLines={1}>
                                        {item.title}
                                    </Text>
                                    {item.description ? (
                                        <Text style={[styles.rowSub, { color: theme.textSecondary }]} numberOfLines={1}>
                                            {item.description}
                                        </Text>
                                    ) : null}
                                </View>
                                <ChevronRight size={20} color={theme.textTertiary} />
                            </Pressable>
                        )}
                    />
                )}

                {section === 'artists' && (
                    <FlatList
                        key="artists"
                        data={artists}
                        keyExtractor={(item) => item.name}
                        contentContainerStyle={styles.listContent}
                        ListEmptyComponent={emptyText('Artists from your saved and downloaded songs will appear here.')}
                        renderItem={({ item }) => (
                            <Pressable
                                style={[styles.row, { borderBottomColor: theme.divider }]}
                                onPress={() => openArtist(item)}
                            >
                                {item.artworkUrl ? (
                                    <Image
                                        source={{ uri: item.artworkUrl }}
                                        style={[styles.artistArt, { backgroundColor: theme.surface }]}
                                    />
                                ) : (
                                    <View style={[styles.artistArt, styles.center, { backgroundColor: theme.surface }]}>
                                        <Mic2 size={20} color={theme.accent} />
                                    </View>
                                )}
                                <View style={{ flex: 1 }}>
                                    <Text style={[styles.rowTitle, { color: theme.textPrimary }]} numberOfLines={1}>
                                        {item.name}
                                    </Text>
                                    <Text style={[styles.rowSub, { color: theme.textSecondary }]}>
                                        {item.tracks.length} {item.tracks.length === 1 ? 'Song' : 'Songs'}
                                    </Text>
                                </View>
                                <ChevronRight size={20} color={theme.textTertiary} />
                            </Pressable>
                        )}
                    />
                )}

                {section === 'albums' && (
                    <FlatList
                        key="albums"
                        data={savedAlbums}
                        keyExtractor={(item) => item.id}
                        numColumns={2}
                        columnWrapperStyle={styles.gridRow}
                        contentContainerStyle={styles.listContent}
                        ListEmptyComponent={emptyText('No saved albums yet. Open any album from Home or Search and tap Save.')}
                        renderItem={({ item }) => (
                            <Pressable style={styles.gridCard} onPress={() => openSavedAlbum(item)}>
                                {item.artworkUrl ? (
                                    <Image
                                        source={{ uri: item.artworkUrl }}
                                        style={[styles.gridArt, { backgroundColor: theme.surface }]}
                                    />
                                ) : (
                                    <View style={[styles.gridArt, styles.center, { backgroundColor: theme.surface }]}>
                                        <Disc3 size={34} color={theme.textSecondary} />
                                    </View>
                                )}
                                <Text style={[styles.gridTitle, { color: theme.textPrimary }]} numberOfLines={1}>
                                    {item.title}
                                </Text>
                                <Text style={[styles.gridSub, { color: theme.textSecondary }]} numberOfLines={1}>
                                    {item.artist}
                                </Text>
                            </Pressable>
                        )}
                    />
                )}

                {section === 'songs' && (
                    <FlatList
                        key="songs"
                        data={favorites}
                        keyExtractor={(item) => item.id}
                        contentContainerStyle={styles.listContent}
                        ListEmptyComponent={emptyText('No favorite songs yet. Tap the star in the player.')}
                        renderItem={({ item }) => (
                            <TrackRow
                                track={item}
                                isActive={currentId === item.id}
                                isDownloaded={item.isOffline}
                                onPress={(track) => void playTrack(track, favorites)}
                                onMorePress={(track) => openSheet(track)}
                            />
                        )}
                    />
                )}

                {section === 'downloaded' && (
                    <FlatList
                        key="downloaded"
                        data={downloaded}
                        keyExtractor={(item) => item.id}
                        contentContainerStyle={styles.listContent}
                        ListEmptyComponent={emptyText('No offline downloads yet. Use ... › Download on any song.')}
                        renderItem={({ item }) => (
                            <TrackRow
                                track={item}
                                isActive={currentId === item.id}
                                isDownloaded
                                onPress={(track) => void playTrack(track, downloaded)}
                                onMorePress={(track) =>
                                    openSheet(track, { onRemoveDownload: (t) => void handleRemoveDownload(t) })
                                }
                            />
                        )}
                    />
                )}
                {sheet}
            </SafeAreaView>
        );
    }

    // ---------- Library home ----------
    return (
        <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]} edges={['top']}>
            <StatusBar barStyle={theme.statusBarStyle} />
            <View style={styles.header}>
                <Text style={[styles.titleInline, { color: theme.textPrimary }]}>Library</Text>
                {plusButton}
            </View>
            {createRow}
            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.homeContent}>
                <View style={styles.categoryList}>
                    {CATEGORIES.map((cat) => {
                        const Icon = cat.icon;
                        return (
                            <Pressable
                                key={cat.key}
                                style={({ pressed }) => [
                                    styles.categoryRow,
                                    { borderBottomColor: theme.divider },
                                    pressed && { opacity: 0.55 },
                                ]}
                                onPress={() => setSection(cat.key)}
                            >
                                <Icon size={24} color={theme.accent} />
                                <Text style={[styles.categoryLabel, { color: theme.textPrimary }]}>{cat.label}</Text>
                                <Text style={[styles.categoryCount, { color: theme.textSecondary }]}>
                                    {counts[cat.key]}
                                </Text>
                                <ChevronRight size={22} color={theme.textTertiary} />
                            </Pressable>
                        );
                    })}
                </View>

                <Text style={[styles.sectionTitle, { color: theme.textPrimary }]}>Recently Added</Text>
                {recentlyAdded.length === 0 ? (
                    emptyText('Albums you save, playlists you create and songs you favorite will show up here.')
                ) : (
                    <View style={styles.recentGrid}>
                        {recentlyAdded.map((item) => (
                            <Pressable key={item.key} style={styles.recentCard} onPress={item.onPress}>
                                {item.artworkUrl ? (
                                    <Image
                                        source={{ uri: item.artworkUrl }}
                                        style={[styles.recentArt, { backgroundColor: theme.surface }]}
                                    />
                                ) : (
                                    <View style={[styles.recentArt, styles.center, { backgroundColor: theme.surface }]}>
                                        {item.kind === 'playlist' ? (
                                            <ListMusic size={38} color={theme.accent} />
                                        ) : item.kind === 'album' ? (
                                            <Disc3 size={38} color={theme.textSecondary} />
                                        ) : (
                                            <Music size={38} color={theme.textSecondary} />
                                        )}
                                    </View>
                                )}
                                <Text style={[styles.gridTitle, { color: theme.textPrimary }]} numberOfLines={1}>
                                    {item.title}
                                </Text>
                                <Text style={[styles.gridSub, { color: theme.textSecondary }]} numberOfLines={1}>
                                    {item.subtitle}
                                </Text>
                            </Pressable>
                        ))}
                    </View>
                )}
            </ScrollView>
            {sheet}
        </SafeAreaView>
    );
};

const styles = StyleSheet.create({
    container: { flex: 1 },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 20,
        paddingTop: 12,
    },
    titleInline: { fontSize: 38, fontWeight: '900', letterSpacing: -1 },
    title: {
        fontSize: 34,
        fontWeight: '800',
        letterSpacing: -0.6,
        paddingHorizontal: 20,
    },
    plusButton: {
        width: 42,
        height: 42,
        borderRadius: 21,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: StyleSheet.hairlineWidth,
    },
    detailBar: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 14,
        paddingTop: 6,
    },
    backBtn: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center' },
    homeContent: { paddingBottom: 40 },
    categoryList: { paddingHorizontal: 20, marginTop: 10 },
    categoryRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 16,
        height: 58,
        borderBottomWidth: StyleSheet.hairlineWidth,
    },
    categoryLabel: { flex: 1, fontSize: 20, fontWeight: '500' },
    categoryCount: { fontSize: 15 },
    sectionTitle: {
        fontSize: 22,
        fontWeight: '800',
        letterSpacing: -0.3,
        paddingHorizontal: 20,
        marginTop: 28,
        marginBottom: 12,
    },
    recentGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'space-between',
        paddingHorizontal: 20,
        rowGap: 16,
    },
    recentCard: { width: '47.5%' },
    recentArt: { width: '100%', aspectRatio: 1, borderRadius: 10 },
    pillRow: { flexDirection: 'row', gap: 12, paddingHorizontal: 20, marginTop: 14, marginBottom: 4 },
    pill: {
        flex: 1,
        height: 46,
        borderRadius: BORDER_RADIUS.md,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
    },
    pillText: { fontSize: 16, fontWeight: '700' },
    listContent: { paddingHorizontal: 20, paddingTop: SPACING.sm, paddingBottom: 40 },
    emptyText: { fontSize: 15, textAlign: 'center', marginTop: 40, paddingHorizontal: 24 },
    createRow: { flexDirection: 'row', gap: 8, paddingHorizontal: 20, paddingTop: 12 },
    input: {
        flex: 1,
        height: 44,
        borderRadius: BORDER_RADIUS.md,
        paddingHorizontal: 14,
        fontSize: 16,
    },
    createButton: {
        width: 44,
        height: 44,
        borderRadius: BORDER_RADIUS.md,
        alignItems: 'center',
        justifyContent: 'center',
    },
    row: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 14,
        paddingVertical: 10,
        borderBottomWidth: StyleSheet.hairlineWidth,
    },
    rowIcon: {
        width: 52,
        height: 52,
        borderRadius: BORDER_RADIUS.sm,
        alignItems: 'center',
        justifyContent: 'center',
    },
    artistArt: { width: 52, height: 52, borderRadius: 26 },
    center: { alignItems: 'center', justifyContent: 'center' },
    rowTitle: { fontSize: 16, fontWeight: '600' },
    rowSub: { fontSize: 13, marginTop: 2 },
    gridRow: { justifyContent: 'space-between', marginBottom: 16 },
    gridCard: { width: '48%' },
    gridArt: { width: '100%', aspectRatio: 1, borderRadius: 10 },
    gridTitle: { fontSize: 15, fontWeight: '600', marginTop: 7 },
    gridSub: { fontSize: 13, marginTop: 2 },
});

export default LibraryScreen;
