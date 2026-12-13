import React, { useCallback, useMemo, useState } from 'react';
import {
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
import { Disc3, ListMusic, Mic2, Plus } from 'lucide-react-native';
import TrackListItem from '../components/track/TrackListItem';
import { BORDER_RADIUS, SPACING } from '../config/theme';
import { getSavedAlbums, SavedAlbumRecord } from '../db/queries/albums';
import { createPlaylist, getFavorites, getPlaylists, PlaylistRecord } from '../db/queries/playlists';
import { getOfflineTracks } from '../db/queries/tracks';
import { useTheme } from '../hooks/useTheme';
import { UnifiedTrack } from '../providers/types';
import { playTrack } from '../services/AudioPlayerService';
import { removeOfflineTrack } from '../services/DownloadService';
import { FeedAlbum } from '../services/HomeFeedService';
import { usePlayerStore } from '../store/playerStore';

type LibraryTab = 'playlists' | 'artists' | 'albums' | 'songs' | 'downloaded';

const TABS: { key: LibraryTab; label: string }[] = [
    { key: 'playlists', label: 'Playlists' },
    { key: 'artists', label: 'Artists' },
    { key: 'albums', label: 'Albums' },
    { key: 'songs', label: 'Songs' },
    { key: 'downloaded', label: 'Downloaded' },
];

const LibraryScreen = () => {
    const navigation = useNavigation<any>();
    const theme = useTheme();
    const currentId = usePlayerStore((s) => s.currentTrack?.id);

    const [activeTab, setActiveTab] = useState<LibraryTab>('playlists');
    const [favorites, setFavorites] = useState<UnifiedTrack[]>([]);
    const [playlists, setPlaylists] = useState<PlaylistRecord[]>([]);
    const [savedAlbums, setSavedAlbums] = useState<SavedAlbumRecord[]>([]);
    const [downloaded, setDownloaded] = useState<UnifiedTrack[]>([]);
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

    const artists = useMemo(() => {
        const map = new Map<string, UnifiedTrack[]>();
        const combined = [...favorites, ...downloaded];
        const seenTrackIds = new Set<string>();
        for (const t of combined) {
            if (seenTrackIds.has(t.id)) continue;
            seenTrackIds.add(t.id);
            const primary = (t.artist.split(',')[0] ?? t.artist).trim();
            if (!primary) continue;
            const list = map.get(primary) ?? [];
            list.push(t);
            map.set(primary, list);
        }
        return Array.from(map.entries())
            .map(([name, tracks]) => ({
                name,
                tracks,
                artworkUrl: tracks[0]?.artworkUrl,
            }))
            .sort((a, b) => a.name.localeCompare(b.name));
    }, [favorites, downloaded]);

    const handleCreatePlaylist = async () => {
        const trimmed = newPlaylistName.trim();
        if (!trimmed) return;
        await createPlaylist(trimmed);
        setNewPlaylistName('');
        await loadLibrary();
    };

    const handleRemoveDownload = async (track: UnifiedTrack) => {
        await removeOfflineTrack(track);
        setDownloaded((prev) => prev.filter((t) => t.id !== track.id));
    };

    const openSavedAlbum = (item: SavedAlbumRecord) => {
        const album: FeedAlbum = {
            id: item.id,
            providerId: item.providerId,
            providerAlbumId: item.providerAlbumId,
            title: item.title,
            artist: item.artist,
            artworkUrl: item.artworkUrl,
            year: item.year,
        };
        navigation.navigate('PlaylistDetail', {
            title: item.title,
            description: item.artist,
            album,
        });
    };

    return (
        <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]} edges={['top']}>
            <StatusBar barStyle={theme.statusBarStyle} />
            <Text style={[styles.title, { color: theme.textPrimary }]}>Library</Text>

            <View style={styles.tabsWrap}>
                <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.segments}
                >
                    {TABS.map((tab) => {
                        const active = activeTab === tab.key;
                        return (
                            <Pressable
                                key={tab.key}
                                style={[
                                    styles.segment,
                                    { backgroundColor: active ? theme.accent : theme.surface },
                                ]}
                                onPress={() => setActiveTab(tab.key)}
                            >
                                <Text
                                    style={[
                                        styles.segmentText,
                                        { color: active ? '#FFFFFF' : theme.textSecondary },
                                    ]}
                                >
                                    {tab.label}
                                </Text>
                            </Pressable>
                        );
                    })}
                </ScrollView>
            </View>

            {activeTab === 'playlists' && (
                <View style={{ flex: 1 }}>
                    <View style={styles.createRow}>
                        <TextInput
                            style={[
                                styles.input,
                                { backgroundColor: theme.surface, color: theme.textPrimary },
                            ]}
                            placeholder="New playlist name"
                            placeholderTextColor={theme.textSecondary}
                            value={newPlaylistName}
                            onChangeText={setNewPlaylistName}
                            onSubmitEditing={handleCreatePlaylist}
                            selectionColor={theme.accent}
                        />
                        <Pressable
                            style={[styles.createButton, { backgroundColor: theme.accent }]}
                            onPress={handleCreatePlaylist}
                        >
                            <Plus size={20} color="#FFFFFF" />
                        </Pressable>
                    </View>
                    <FlatList
                        data={playlists}
                        keyExtractor={(item) => item.id}
                        contentContainerStyle={styles.listContent}
                        ListEmptyComponent={
                            <Text style={[styles.emptyText, { color: theme.textSecondary }]}>
                                No playlists yet. Create one above.
                            </Text>
                        }
                        renderItem={({ item }) => (
                            <Pressable
                                style={[styles.row, { borderBottomColor: theme.divider }]}
                                onPress={() =>
                                    navigation.navigate('PlaylistDetail', {
                                        playlistId: item.id,
                                        title: item.title,
                                        description: item.description,
                                    })
                                }
                            >
                                <View style={[styles.rowIcon, { backgroundColor: theme.surface }]}>
                                    <ListMusic size={22} color={theme.accent} />
                                </View>
                                <View style={{ flex: 1 }}>
                                    <Text style={[styles.rowTitle, { color: theme.textPrimary }]}>
                                        {item.title}
                                    </Text>
                                    {item.description ? (
                                        <Text
                                            style={[styles.rowSub, { color: theme.textSecondary }]}
                                            numberOfLines={1}
                                        >
                                            {item.description}
                                        </Text>
                                    ) : null}
                                </View>
                            </Pressable>
                        )}
                    />
                </View>
            )}

            {activeTab === 'artists' && (
                <FlatList
                    data={artists}
                    keyExtractor={(item) => item.name}
                    contentContainerStyle={styles.listContent}
                    ListEmptyComponent={
                        <Text style={[styles.emptyText, { color: theme.textSecondary }]}>
                            Artists from your saved and downloaded songs will appear here.
                        </Text>
                    }
                    renderItem={({ item }) => (
                        <Pressable
                            style={[styles.row, { borderBottomColor: theme.divider }]}
                            onPress={() =>
                                navigation.navigate('PlaylistDetail', {
                                    title: item.name,
                                    description: `${item.tracks.length} ${
                                        item.tracks.length === 1 ? 'song' : 'songs'
                                    } in Library`,
                                    tracks: item.tracks,
                                })
                            }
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
                        </Pressable>
                    )}
                />
            )}

            {activeTab === 'albums' && (
                <FlatList
                    data={savedAlbums}
                    keyExtractor={(item) => item.id}
                    numColumns={2}
                    columnWrapperStyle={styles.albumGridRow}
                    contentContainerStyle={styles.listContent}
                    ListEmptyComponent={
                        <Text style={[styles.emptyText, { color: theme.textSecondary }]}>
                            No saved albums yet. Open any album from Home or Search and tap Save.
                        </Text>
                    }
                    renderItem={({ item }) => (
                        <Pressable style={styles.albumCard} onPress={() => openSavedAlbum(item)}>
                            {item.artworkUrl ? (
                                <Image
                                    source={{ uri: item.artworkUrl }}
                                    style={[styles.albumArt, { backgroundColor: theme.surface }]}
                                />
                            ) : (
                                <View style={[styles.albumArt, styles.center, { backgroundColor: theme.surface }]}>
                                    <Disc3 size={34} color={theme.textSecondary} />
                                </View>
                            )}
                            <Text style={[styles.albumTitle, { color: theme.textPrimary }]} numberOfLines={1}>
                                {item.title}
                            </Text>
                            <Text style={[styles.albumArtist, { color: theme.textSecondary }]} numberOfLines={1}>
                                {item.artist}
                            </Text>
                        </Pressable>
                    )}
                />
            )}

            {activeTab === 'songs' && (
                <FlatList
                    data={favorites}
                    keyExtractor={(item) => item.id}
                    contentContainerStyle={styles.listContent}
                    ListEmptyComponent={
                        <Text style={[styles.emptyText, { color: theme.textSecondary }]}>
                            No favorite songs yet. Tap the heart in the player.
                        </Text>
                    }
                    renderItem={({ item }) => (
                        <TrackListItem
                            track={item}
                            isActive={currentId === item.id}
                            onPress={(track) => void playTrack(track, favorites)}
                        />
                    )}
                />
            )}

            {activeTab === 'downloaded' && (
                <FlatList
                    data={downloaded}
                    keyExtractor={(item) => item.id}
                    contentContainerStyle={styles.listContent}
                    ListEmptyComponent={
                        <Text style={[styles.emptyText, { color: theme.textSecondary }]}>
                            No offline downloads yet. Tap Download in the player or on an album.
                        </Text>
                    }
                    renderItem={({ item }) => (
                        <TrackListItem
                            track={item}
                            isActive={currentId === item.id}
                            onPress={(track) => void playTrack(track, downloaded)}
                            onRemovePress={handleRemoveDownload}
                        />
                    )}
                />
            )}
        </SafeAreaView>
    );
};

const styles = StyleSheet.create({
    container: { flex: 1 },
    title: {
        fontSize: 34,
        fontWeight: '800',
        letterSpacing: -0.6,
        paddingHorizontal: 20,
        paddingTop: 12,
    },
    tabsWrap: { marginTop: 14, marginBottom: 6 },
    segments: { paddingHorizontal: 20, gap: 8 },
    segment: {
        paddingHorizontal: 16,
        paddingVertical: 8,
        borderRadius: BORDER_RADIUS.round,
    },
    segmentText: { fontSize: 14, fontWeight: '700' },
    listContent: { paddingHorizontal: 20, paddingTop: SPACING.sm, paddingBottom: 40 },
    emptyText: { fontSize: 15, textAlign: 'center', marginTop: 52, paddingHorizontal: 24 },
    createRow: { flexDirection: 'row', gap: 8, paddingHorizontal: 20, paddingTop: 10 },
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
    albumGridRow: { justifyContent: 'space-between', marginBottom: 16 },
    albumCard: { width: '48%' },
    albumArt: { width: '100%', aspectRatio: 1, borderRadius: 10 },
    albumTitle: { fontSize: 15, fontWeight: '600', marginTop: 7 },
    albumArtist: { fontSize: 13, marginTop: 2 },
});

export default LibraryScreen;
