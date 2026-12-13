import React from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { Music, Pause, Play, SkipForward } from 'lucide-react-native';
import { BORDER_RADIUS } from '../../config/theme';
import { useAudioPlayer } from '../../hooks/useAudioPlayer';
import { useTheme } from '../../hooks/useTheme';
import { usePlayerStore } from '../../store/playerStore';

const MiniPlayer: React.FC = () => {
    const theme = useTheme();
    const { currentTrack, isPlaying, togglePlayPause, skipToNext } = useAudioPlayer();

    if (!currentTrack) return null;

    return (
        <Pressable
            onPress={() => usePlayerStore.getState().setPlayerExpanded(true)}
            style={[
                styles.container,
                {
                    backgroundColor: theme.surface,
                    borderTopColor: theme.divider,
                    borderBottomColor: theme.divider,
                },
            ]}
        >
            {currentTrack.artworkUrl ? (
                <Image
                    source={{ uri: currentTrack.artworkUrl }}
                    style={[styles.art, { backgroundColor: theme.surfaceElevated }]}
                />
            ) : (
                <View style={[styles.art, styles.placeholder, { backgroundColor: theme.surfaceElevated }]}>
                    <Music size={18} color={theme.textSecondary} />
                </View>
            )}

            <View style={styles.meta}>
                <Text style={[styles.title, { color: theme.textPrimary }]} numberOfLines={1}>
                    {currentTrack.title}
                </Text>
                <Text style={[styles.artist, { color: theme.textSecondary }]} numberOfLines={1}>
                    {currentTrack.artist}
                </Text>
            </View>

            <View style={styles.controls}>
                <Pressable onPress={togglePlayPause} style={styles.controlBtn} hitSlop={8}>
                    {isPlaying ? (
                        <Pause size={22} color={theme.textPrimary} fill={theme.textPrimary} />
                    ) : (
                        <Play size={22} color={theme.textPrimary} fill={theme.textPrimary} />
                    )}
                </Pressable>
                <Pressable onPress={skipToNext} style={styles.controlBtn} hitSlop={8}>
                    <SkipForward size={22} color={theme.textPrimary} fill={theme.textPrimary} />
                </Pressable>
            </View>
        </Pressable>
    );
};

const styles = StyleSheet.create({
    container: {
        height: 62,
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 14,
        gap: 12,
        borderTopWidth: StyleSheet.hairlineWidth,
        borderBottomWidth: StyleSheet.hairlineWidth,
    },
    art: {
        width: 44,
        height: 44,
        borderRadius: BORDER_RADIUS.sm,
    },
    placeholder: {
        alignItems: 'center',
        justifyContent: 'center',
    },
    meta: {
        flex: 1,
    },
    title: {
        fontSize: 15,
        fontWeight: '700',
    },
    artist: {
        fontSize: 13,
        marginTop: 1,
    },
    controls: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
    },
    controlBtn: {
        width: 38,
        height: 38,
        alignItems: 'center',
        justifyContent: 'center',
    },
});

export default MiniPlayer;
