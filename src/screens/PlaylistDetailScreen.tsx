import React, { useCallback, useEffect, useState } from 'react';
import { FlatList, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRoute } from '@react-navigation/native';
import { ArrowLeft, Trash2 } from 'lucide-react-native';
import MiniPlayer from '../components/player/MiniPlayer';
import TrackListItem from '../components/track/TrackListItem';
import { COLORS, SPACING } from '../config/theme';
import {
    getPlaylistTracks,
    removeTrackFromPlaylist,
} from '../db/queries/playlists';
import { useAudioPlayer } from '../hooks/useAudioPlayer';
import { UnifiedTrack } from '../providers/types';

const PlaylistDetailScreen = () => {
    const navigation = useNavigation();
    const route = useRoute<any>();
    const { playlistId, title, description } = route.params || {};
    const { currentTrack, playTrack } = useAudioPlayer();
    const [tracks, setTracks] = useState<UnifiedTrack[]>([]);

    const loadTracks = useCallback(async () => {
        if (!playlistId) return;
        const list = await getPlaylistTracks(playlistId);
        setTracks(list);
    }, [playlistId]);

    useEffect(() => {
        loadTracks();
    }, [loadTracks]);

    const handleRemove = async (trackId: string) => {
        if (!playlistId) return;
        await removeTrackFromPlaylist(playlistId, trackId);
        await loadTracks();
    };

    return (
        <SafeAreaView style={styles.container} edges={['top']}>
            <View style={styles.header}>
                <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
                    <ArrowLeft size={24} color={COLORS.textPrimary} />
                </TouchableOpacity>
                <View style={styles.headerText}>
                    <Text style={styles.title} numberOfLines={1}>
                        {title || 'Playlist'}
                    </Text>
                    {description ? (
                        <Text style={styles.subtitle} numberOfLines={1}>
                            {description}
                        </Text>
                    ) : null}
                </View>
            </View>

            <FlatList
                data={tracks}
                keyExtractor={(item) => item.id}
                contentContainerStyle={styles.listContent}
                ListEmptyComponent={
                    <Text style={styles.emptyText}>This playlist has no tracks yet.</Text>
                }
                renderItem={({ item }) => (
                    <View style={styles.row}>
                        <View style={styles.trackWrapper}>
                            <TrackListItem
                                track={item}
                                isActive={currentTrack?.id === item.id}
                                onPress={(track) => playTrack(track, tracks)}
                            />
                        </View>
                        <TouchableOpacity
                            style={styles.removeBtn}
                            onPress={() => handleRemove(item.id)}
                        >
                            <Trash2 size={18} color={COLORS.error} />
                        </TouchableOpacity>
                    </View>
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
        paddingHorizontal: SPACING.md,
        paddingVertical: SPACING.md,
        borderBottomWidth: 1,
        borderBottomColor: COLORS.divider,
    },
    backBtn: {
        marginRight: SPACING.md,
        padding: SPACING.xs,
    },
    headerText: {
        flex: 1,
    },
    title: {
        color: COLORS.primary,
        fontSize: 20,
        fontWeight: '700',
    },
    subtitle: {
        color: COLORS.textSecondary,
        fontSize: 12,
        marginTop: 2,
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
    row: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    trackWrapper: {
        flex: 1,
    },
    removeBtn: {
        padding: SPACING.sm,
        marginBottom: SPACING.sm,
    },
});

export default PlaylistDetailScreen;
