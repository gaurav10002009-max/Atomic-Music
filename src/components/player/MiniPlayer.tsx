import React from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { Music, Pause, Play, SkipForward } from 'lucide-react-native';
import { COLORS } from '../../config/theme';
import { usePlaybackProgress } from '../../hooks/useAudioPlayer';
import { useTheme } from '../../hooks/useTheme';
import { skipToNext, togglePlayPause } from '../../services/AudioPlayerService';
import { usePlayerStore } from '../../store/playerStore';

const ProgressLine: React.FC<{ color: string }> = ({ color }) => {
    const { position, duration } = usePlaybackProgress(1000);
    const ratio = duration > 0 ? Math.min(1, position / duration) : 0;
    return (
        <View style={styles.progressTrack} pointerEvents="none">
            <View style={[styles.progressFill, { width: `${ratio * 100}%`, backgroundColor: color }]} />
        </View>
    );
};

const MiniPlayer: React.FC = () => {
    const theme = useTheme();
    const currentTrack = usePlayerStore((s) => s.currentTrack);
    const isPlaying = usePlayerStore((s) => s.isPlaying);

    if (!currentTrack) return null;

    const openPlayer = () => usePlayerStore.getState().setPlayerExpanded(true);

    // Siblings (not nested touchables): the info area opens the player, the buttons control playback.
    return (
        <View style={styles.container}>
            <Pressable style={styles.main} onPress={openPlayer} android_ripple={{ color: '#ffffff18' }}>
                {currentTrack.artworkUrl ? (
                    <Image source={{ uri: currentTrack.artworkUrl }} style={styles.artwork} />
                ) : (
                    <View style={[styles.artwork, styles.placeholder]}>
                        <Music size={18} color={COLORS.textSecondary} />
                    </View>
                )}
                <View style={styles.info}>
                    <Text style={styles.title} numberOfLines={1}>
                        {currentTrack.title}
                    </Text>
                    <Text style={styles.artist} numberOfLines={1}>
                        {currentTrack.artist}
                    </Text>
                </View>
            </Pressable>
            <Pressable style={styles.button} onPress={togglePlayPause} hitSlop={6}>
                {isPlaying ? (
                    <Pause size={26} color={COLORS.textPrimary} fill={COLORS.textPrimary} />
                ) : (
                    <Play size={26} color={COLORS.textPrimary} fill={COLORS.textPrimary} />
                )}
            </Pressable>
            <Pressable style={styles.button} onPress={skipToNext} hitSlop={6}>
                <SkipForward size={24} color={COLORS.textPrimary} fill={COLORS.textPrimary} />
            </Pressable>
            <ProgressLine color={theme.accent} />
        </View>
    );
};

const styles = StyleSheet.create({
    container: {
        flexDirection: 'row',
        alignItems: 'center',
        marginHorizontal: 10,
        marginBottom: 6,
        backgroundColor: '#242426',
        borderRadius: 14,
        overflow: 'hidden',
    },
    main: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 8,
        paddingLeft: 8,
    },
    artwork: {
        width: 44,
        height: 44,
        borderRadius: 8,
        backgroundColor: COLORS.surface,
    },
    placeholder: {
        alignItems: 'center',
        justifyContent: 'center',
    },
    info: {
        flex: 1,
        marginLeft: 12,
        marginRight: 4,
    },
    title: {
        color: COLORS.textPrimary,
        fontSize: 15,
        fontWeight: '600',
    },
    artist: {
        color: COLORS.textSecondary,
        fontSize: 13,
        marginTop: 1,
    },
    button: {
        width: 44,
        height: 52,
        alignItems: 'center',
        justifyContent: 'center',
    },
    progressTrack: {
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: 0,
        height: 2,
        backgroundColor: 'rgba(255,255,255,0.08)',
    },
    progressFill: {
        height: '100%',
    },
});

export default MiniPlayer;
