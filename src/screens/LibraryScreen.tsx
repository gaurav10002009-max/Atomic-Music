import React, { useCallback, useState } from 'react';
import {
    FlatList,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { Heart, ListMusic, Plus } from 'lucide-react-native';
import MiniPlayer from '../components/player/MiniPlayer';
import TrackListItem from '../components/track/TrackListItem';
import { BORDER_RADIUS, COLORS, SPACING } from '../config/theme';
import {
    createPlaylist,
    getFavorites,
    getPlaylists,
    PlaylistRecord,
} from '../db/queries/playlists';
import { useAudioPlayer } from '../hooks/useAudioPlayer';
import { UnifiedTrack } from '../providers/types';

type LibraryTab = 'favorites' | 'playlists';

const LibraryScreen = () => {
    const navigation = useNavigation<any>();
    const { currentTrack, playTrack } = useAudioPlayer();
    const [activeTab, setActiveTab] = useState<LibraryTab>('favorites');
    const [favorites, setFavorites] = useState<UnifiedTrack[]>([]);
    const [playlists, setPlaylists] = useState<PlaylistRecord[]>([]);
    const [newPlaylistName, setNewPlaylistName] = useState('');

    const loadLibrary = useCallback(async () => {
        try {
            const [favs, pls] = await Promise.all([getFavorites(), getPlaylists()]);
            setFavorites(favs);
            setPlaylists(pls);
        } catch (error) {
            console.warn('Failed to load library:', error);
        }
    }, []);

    useFocusEffect(
        useCallback(() => {
            loadLibrary();
        }, [loadLibrary])
    );

    const handleCreatePlaylist = async () => {
        const trimmed = newPlaylistName.trim();
        if (!trimmed) return;
        await createPlaylist(trimmed);
        setNewPlaylistName('');
        await loadLibrary();
    };

    return (
        <SafeAreaView style={styles.container} edges={['top']}>
            <View style={styles.header}>
                <Text style={styles.title}>Your Library</Text>
                <View style={styles.tabRow}>
                    <TouchableOpacity
                        style={[styles.tab, activeTab === 'favorites' && styles.activeTab]}
                        onPress={() => setActiveTab('favorites')}
                    >
                        <Heart
                            size={16}
                            color={
                                activeTab === 'favorites'
                                    ? COLORS.accent
                                    : COLORS.textSecondary
                            }
                        />
                        <Text
                            style={[
                                styles.tabText,
                                activeTab === 'favorites' && styles.activeTabText,
                            ]}
                        >
                            Favorites ({favorites.length})
                        </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                        style={[styles.tab, activeTab === 'playlists' && styles.activeTab]}
                        onPress={() => setActiveTab('playlists')}
                    >
                        <ListMusic
                            size={16}
                            color={
                                activeTab === 'playlists'
                                    ? COLORS.accent
                                    : COLORS.textSecondary
                            }
                        />
                        <Text
                            style={[
                                styles.tabText,
                                activeTab === 'playlists' && styles.activeTabText,
                            ]}
                        >
                            Playlists ({playlists.length})
                        </Text>
                    </TouchableOpacity>
                </View>
            </View>

            {activeTab === 'favorites' ? (
                <FlatList
                    data={favorites}
                    keyExtractor={(item) => item.id}
                    contentContainerStyle={styles.listContent}
                    ListEmptyComponent={
                        <Text style={styles.emptyText}>
                            No favorite tracks yet. Tap the heart in Now Playing!
                        </Text>
                    }
                    renderItem={({ item }) => (
                        <TrackListItem
                            track={item}
                            isActive={currentTrack?.id === item.id}
                            onPress={(track) => playTrack(track, favorites)}
                        />
                    )}
                />
            ) : (
                <View style={styles.playlistsWrapper}>
                    <View style={styles.createRow}>
                        <TextInput
                            style={styles.input}
                            placeholder="New playlist name..."
                            placeholderTextColor={COLORS.textSecondary}
                            value={newPlaylistName}
                            onChangeText={setNewPlaylistName}
                            onSubmitEditing={handleCreatePlaylist}
                        />
                        <TouchableOpacity
                            style={styles.createButton}
                            onPress={handleCreatePlaylist}
                        >
                            <Plus size={20} color={COLORS.background} />
                        </TouchableOpacity>
                    </View>

                    <FlatList
                        data={playlists}
                        keyExtractor={(item) => item.id}
                        contentContainerStyle={styles.listContent}
                        ListEmptyComponent={
                            <Text style={styles.emptyText}>
                                No playlists yet. Create one above.
                            </Text>
                        }
                        renderItem={({ item }) => (
                            <TouchableOpacity
                                style={styles.playlistCard}
                                onPress={() =>
                                    navigation.navigate('PlaylistDetail', {
                                        playlistId: item.id,
                                        title: item.title,
                                        description: item.description,
                                    })
                                }
                            >
                                <ListMusic size={22} color={COLORS.primary} />
                                <View style={styles.playlistInfo}>
                                    <Text style={styles.playlistTitle}>{item.title}</Text>
                                    {item.description ? (
                                        <Text style={styles.playlistDesc} numberOfLines={1}>
                                            {item.description}
                                        </Text>
                                    ) : null}
                                </View>
                            </TouchableOpacity>
                        )}
                    />
                </View>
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
        paddingHorizontal: SPACING.md,
        paddingTop: SPACING.sm,
        paddingBottom: SPACING.md,
        borderBottomWidth: 1,
        borderBottomColor: COLORS.divider,
    },
    title: {
        color: COLORS.primary,
        fontSize: 22,
        fontWeight: '800',
        marginBottom: SPACING.md,
    },
    tabRow: {
        flexDirection: 'row',
        gap: SPACING.sm,
    },
    tab: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: SPACING.md,
        paddingVertical: 8,
        borderRadius: BORDER_RADIUS.round,
        backgroundColor: COLORS.surface,
        borderWidth: 1,
        borderColor: COLORS.divider,
        gap: 6,
    },
    activeTab: {
        backgroundColor: COLORS.transparentGold,
        borderColor: COLORS.primary,
    },
    tabText: {
        color: COLORS.textSecondary,
        fontSize: 13,
        fontWeight: '600',
    },
    activeTabText: {
        color: COLORS.accent,
    },
    listContent: {
        padding: SPACING.md,
        paddingBottom: SPACING.xl,
    },
    emptyText: {
        color: COLORS.textSecondary,
        fontSize: 14,
        textAlign: 'center',
        marginTop: SPACING.xl,
    },
    playlistsWrapper: {
        flex: 1,
    },
    createRow: {
        flexDirection: 'row',
        paddingHorizontal: SPACING.md,
        paddingTop: SPACING.md,
        gap: SPACING.sm,
    },
    input: {
        flex: 1,
        backgroundColor: COLORS.surface,
        borderRadius: BORDER_RADIUS.md,
        borderWidth: 1,
        borderColor: COLORS.divider,
        color: COLORS.textPrimary,
        paddingHorizontal: SPACING.md,
        height: 44,
    },
    createButton: {
        width: 44,
        height: 44,
        borderRadius: BORDER_RADIUS.md,
        backgroundColor: COLORS.primary,
        alignItems: 'center',
        justifyContent: 'center',
    },
    playlistCard: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: COLORS.surface,
        borderRadius: BORDER_RADIUS.md,
        borderWidth: 1,
        borderColor: COLORS.divider,
        padding: SPACING.md,
        marginBottom: SPACING.sm,
        gap: SPACING.md,
    },
    playlistInfo: {
        flex: 1,
    },
    playlistTitle: {
        color: COLORS.textPrimary,
        fontSize: 16,
        fontWeight: '600',
    },
    playlistDesc: {
        color: COLORS.textSecondary,
        fontSize: 12,
        marginTop: 2,
    },
});

export default LibraryScreen;
