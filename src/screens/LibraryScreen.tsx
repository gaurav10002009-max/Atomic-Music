import React, { useCallback, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { ListMusic, Plus } from 'lucide-react-native';
import TrackListItem from '../components/track/TrackListItem';
import { BORDER_RADIUS, COLORS, SPACING } from '../config/theme';
import { createPlaylist, getFavorites, getPlaylists, PlaylistRecord } from '../db/queries/playlists';
import { useTheme } from '../hooks/useTheme';
import { UnifiedTrack } from '../providers/types';
import { playTrack } from '../services/AudioPlayerService';
import { usePlayerStore } from '../store/playerStore';

type LibraryTab = 'favorites' | 'playlists';

const LibraryScreen = () => {
    const navigation = useNavigation<any>();
    const theme = useTheme();
    const currentId = usePlayerStore((s) => s.currentTrack?.id);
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
            void loadLibrary();
        }, [loadLibrary])
    );

    const handleCreatePlaylist = async () => {
        const trimmed = newPlaylistName.trim();
        if (!trimmed) return;
        await createPlaylist(trimmed);
        setNewPlaylistName('');
        await loadLibrary();
    };

    const segment = (tab: LibraryTab, label: string) => (
        <Pressable
            style={[styles.segment, activeTab === tab && { backgroundColor: theme.accent }]}
            onPress={() => setActiveTab(tab)}
        >
            <Text style={[styles.segmentText, activeTab === tab && { color: '#FFFFFF' }]}>{label}</Text>
        </Pressable>
    );

    return (
        <SafeAreaView style={styles.container} edges={['top']}>
            <Text style={styles.title}>Library</Text>
            <View style={styles.segments}>
                {segment('favorites', `Favorites (${favorites.length})`)}
                {segment('playlists', `Playlists (${playlists.length})`)}
            </View>

            {activeTab === 'favorites' ? (
                <FlatList
                    data={favorites}
                    keyExtractor={(item) => item.id}
                    contentContainerStyle={styles.listContent}
                    ListEmptyComponent={
                        <Text style={styles.emptyText}>No favorites yet. Tap the heart in the player.</Text>
                    }
                    renderItem={({ item }) => (
                        <TrackListItem
                            track={item}
                            isActive={currentId === item.id}
                            onPress={(track) => void playTrack(track, favorites)}
                        />
                    )}
                />
            ) : (
                <View style={{ flex: 1 }}>
                    <View style={styles.createRow}>
                        <TextInput
                            style={styles.input}
                            placeholder="New playlist"
                            placeholderTextColor={COLORS.textSecondary}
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
                        ListEmptyComponent={<Text style={styles.emptyText}>No playlists yet. Create one above.</Text>}
                        renderItem={({ item }) => (
                            <Pressable
                                style={styles.playlistRow}
                                onPress={() =>
                                    navigation.navigate('PlaylistDetail', {
                                        playlistId: item.id,
                                        title: item.title,
                                        description: item.description,
                                    })
                                }
                            >
                                <View style={styles.playlistIcon}>
                                    <ListMusic size={22} color={theme.accent} />
                                </View>
                                <View style={{ flex: 1 }}>
                                    <Text style={styles.playlistTitle}>{item.title}</Text>
                                    {item.description ? (
                                        <Text style={styles.playlistDesc} numberOfLines={1}>
                                            {item.description}
                                        </Text>
                                    ) : null}
                                </View>
                            </Pressable>
                        )}
                    />
                </View>
            )}
        </SafeAreaView>
    );
};

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: COLORS.background },
    title: {
        color: COLORS.textPrimary,
        fontSize: 34,
        fontWeight: '800',
        letterSpacing: -0.5,
        paddingHorizontal: 20,
        paddingTop: 12,
    },
    segments: {
        flexDirection: 'row',
        gap: 8,
        paddingHorizontal: 20,
        paddingTop: 14,
        paddingBottom: 6,
    },
    segment: {
        paddingHorizontal: 16,
        paddingVertical: 8,
        borderRadius: BORDER_RADIUS.round,
        backgroundColor: COLORS.surface,
    },
    segmentText: { color: COLORS.textSecondary, fontSize: 14, fontWeight: '700' },
    listContent: { paddingHorizontal: 20, paddingTop: SPACING.sm, paddingBottom: 32 },
    emptyText: { color: COLORS.textSecondary, fontSize: 15, textAlign: 'center', marginTop: 48 },
    createRow: { flexDirection: 'row', gap: 8, paddingHorizontal: 20, paddingTop: 12 },
    input: {
        flex: 1,
        height: 44,
        borderRadius: BORDER_RADIUS.md,
        backgroundColor: COLORS.surface,
        color: COLORS.textPrimary,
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
    playlistRow: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 10 },
    playlistIcon: {
        width: 54,
        height: 54,
        borderRadius: BORDER_RADIUS.sm,
        backgroundColor: COLORS.surface,
        alignItems: 'center',
        justifyContent: 'center',
    },
    playlistTitle: { color: COLORS.textPrimary, fontSize: 16, fontWeight: '600' },
    playlistDesc: { color: COLORS.textSecondary, fontSize: 14, marginTop: 2 },
});

export default LibraryScreen;
