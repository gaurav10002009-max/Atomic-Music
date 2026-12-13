import React, { useCallback, useEffect, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRoute } from '@react-navigation/native';
import { ArrowLeft, Play, Shuffle, Trash2 } from 'lucide-react-native';
import MiniPlayer from '../components/player/MiniPlayer';
import TrackListItem from '../components/track/TrackListItem';
import { BORDER_RADIUS, COLORS, SPACING, withAlpha } from '../config/theme';
import { getPlaylistTracks, removeTrackFromPlaylist } from '../db/queries/playlists';
import { useTheme } from '../hooks/useTheme';
import { UnifiedTrack } from '../providers/types';
import { playTrack } from '../services/AudioPlayerService';
import { usePlayerStore } from '../store/playerStore';

const shuffled = (list: UnifiedTrack[]): UnifiedTrack[] => {
    const copy = [...list];
    for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
};

/** Shows either a saved playlist (`playlistId`) or a ready-made list such as a Smart Mix (`tracks`). */
const PlaylistDetailScreen = () => {
    const navigation = useNavigation();
    const route = useRoute<any>();
    const theme = useTheme();
    const { playlistId, title, description, tracks: presetTracks } = route.params || {};
    const currentId = usePlayerStore((s) => s.currentTrack?.id);
    const [tracks, setTracks] = useState<UnifiedTrack[]>(presetTracks ?? []);

    const loadTracks = useCallback(async () => {
        if (!playlistId) return;
        setTracks(await getPlaylistTracks(playlistId));
    }, [playlistId]);

    useEffect(() => {
        void loadTracks();
    }, [loadTracks]);

    const handleRemove = async (trackId: string) => {
        if (!playlistId) return;
        await removeTrackFromPlaylist(playlistId, trackId);
        await loadTracks();
    };

    const playAll = (list: UnifiedTrack[]) => {
        if (list.length > 0) void playTrack(list[0], list);
    };

    return (
        <SafeAreaView style={styles.container} edges={['top']}>
            <View style={styles.header}>
                <Pressable onPress={() => navigation.goBack()} style={styles.backButton} hitSlop={8}>
                    <ArrowLeft size={24} color={theme.accent} />
                </Pressable>
            </View>

            <FlatList
                data={tracks}
                keyExtractor={(item) => item.id}
                contentContainerStyle={styles.listContent}
                ListHeaderComponent={
                    <View style={styles.hero}>
                        <Text style={styles.title}>{title || 'Playlist'}</Text>
                        {description ? <Text style={styles.subtitle}>{description}</Text> : null}
                        <View style={styles.actions}>
                            <Pressable
                                style={[styles.action, { backgroundColor: withAlpha(theme.accent, 0.16) }]}
                                onPress={() => playAll(tracks)}
                            >
                                <Play size={18} color={theme.accent} fill={theme.accent} />
                                <Text style={[styles.actionText, { color: theme.accent }]}>Play</Text>
                            </Pressable>
                            <Pressable
                                style={[styles.action, { backgroundColor: withAlpha(theme.accent, 0.16) }]}
                                onPress={() => playAll(shuffled(tracks))}
                            >
                                <Shuffle size={18} color={theme.accent} />
                                <Text style={[styles.actionText, { color: theme.accent }]}>Shuffle</Text>
                            </Pressable>
                        </View>
                    </View>
                }
                ListEmptyComponent={<Text style={styles.emptyText}>Nothing here yet.</Text>}
                renderItem={({ item }) => (
                    <TrackListItem
                        track={item}
                        isActive={currentId === item.id}
                        onPress={(track) => void playTrack(track, tracks)}
                        rightElement={
                            playlistId ? (
                                <Pressable onPress={() => handleRemove(item.id)} hitSlop={8} style={styles.removeButton}>
                                    <Trash2 size={18} color={COLORS.textSecondary} />
                                </Pressable>
                            ) : undefined
                        }
                    />
                )}
            />
            <MiniPlayer />
        </SafeAreaView>
    );
};

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: COLORS.background },
    header: { paddingHorizontal: 12, paddingTop: 6 },
    backButton: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
    listContent: { paddingHorizontal: 20, paddingBottom: 24 },
    hero: { paddingTop: 4, paddingBottom: SPACING.md },
    title: { color: COLORS.textPrimary, fontSize: 32, fontWeight: '800', letterSpacing: -0.5 },
    subtitle: { color: COLORS.textSecondary, fontSize: 15, marginTop: 4 },
    actions: { flexDirection: 'row', gap: 12, marginTop: 18 },
    action: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        height: 46,
        borderRadius: BORDER_RADIUS.md,
    },
    actionText: { fontSize: 16, fontWeight: '700' },
    emptyText: { color: COLORS.textSecondary, fontSize: 15, textAlign: 'center', marginTop: 40 },
    removeButton: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
});

export default PlaylistDetailScreen;
