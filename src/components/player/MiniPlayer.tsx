import React from 'react';
import { Image, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { Music, Pause, Play, SkipForward } from 'lucide-react-native';
import { BORDER_RADIUS, COLORS, SPACING } from '../../config/theme';
import { useAudioPlayer } from '../../hooks/useAudioPlayer';

const MiniPlayer: React.FC = () => {
    const navigation = useNavigation<any>();
    const { currentTrack, isPlaying, togglePlayPause, skipToNext } = useAudioPlayer();

    if (!currentTrack) {
        return null;
    }

    return (
        <TouchableOpacity
            style={styles.container}
            onPress={() => navigation.navigate('NowPlaying')}
            activeOpacity={0.9}
        >
            {currentTrack.artworkUrl ? (
                <Image source={{ uri: currentTrack.artworkUrl }} style={styles.artwork} />
            ) : (
                <View style={[styles.artwork, styles.placeholder]}>
                    <Music size={18} color={COLORS.primary} />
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

            <TouchableOpacity
                style={styles.controlButton}
                onPress={togglePlayPause}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
                {isPlaying ? (
                    <Pause size={22} color={COLORS.primary} />
                ) : (
                    <Play size={22} color={COLORS.primary} />
                )}
            </TouchableOpacity>

            <TouchableOpacity
                style={styles.controlButton}
                onPress={skipToNext}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
                <SkipForward size={20} color={COLORS.textPrimary} />
            </TouchableOpacity>
        </TouchableOpacity>
    );
};

const styles = StyleSheet.create({
    container: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: COLORS.surface,
        borderTopWidth: 1,
        borderColor: COLORS.primary,
        borderRadius: BORDER_RADIUS.md,
        marginHorizontal: SPACING.sm,
        marginBottom: SPACING.sm,
        padding: SPACING.sm,
    },
    artwork: {
        width: 42,
        height: 42,
        borderRadius: BORDER_RADIUS.sm,
        marginRight: SPACING.sm,
    },
    placeholder: {
        backgroundColor: COLORS.background,
        alignItems: 'center',
        justifyContent: 'center',
    },
    info: {
        flex: 1,
        marginRight: SPACING.sm,
    },
    title: {
        color: COLORS.textPrimary,
        fontSize: 14,
        fontWeight: '600',
    },
    artist: {
        color: COLORS.textSecondary,
        fontSize: 12,
    },
    controlButton: {
        padding: SPACING.xs,
        marginLeft: SPACING.xs,
    },
});

export default MiniPlayer;
