import React from 'react';
import { Image, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Music } from 'lucide-react-native';
import { BORDER_RADIUS, COLORS, SPACING } from '../../config/theme';
import { UnifiedTrack } from '../../providers/types';

interface TrackListItemProps {
    track: UnifiedTrack;
    isActive?: boolean;
    onPress: (track: UnifiedTrack) => void;
}

const formatDuration = (seconds: number): string => {
    if (!seconds || seconds <= 0) return '0:00';
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
};

const TrackListItem: React.FC<TrackListItemProps> = ({
    track,
    isActive = false,
    onPress,
}) => {
    return (
        <TouchableOpacity
            style={[styles.container, isActive && styles.activeContainer]}
            onPress={() => onPress(track)}
            activeOpacity={0.75}
        >
            {track.artworkUrl ? (
                <Image source={{ uri: track.artworkUrl }} style={styles.artwork} />
            ) : (
                <View style={[styles.artwork, styles.placeholderArtwork]}>
                    <Music size={20} color={COLORS.primary} />
                </View>
            )}

            <View style={styles.info}>
                <Text
                    style={[styles.title, isActive && styles.activeTitle]}
                    numberOfLines={1}
                >
                    {track.title}
                </Text>
                <Text style={styles.artist} numberOfLines={1}>
                    {track.artist} • {track.providerId.toUpperCase()}
                </Text>
            </View>

            <Text style={styles.duration}>{formatDuration(track.duration)}</Text>
        </TouchableOpacity>
    );
};

const styles = StyleSheet.create({
    container: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: COLORS.surface,
        padding: SPACING.sm,
        borderRadius: BORDER_RADIUS.md,
        marginBottom: SPACING.sm,
        borderWidth: 1,
        borderColor: COLORS.divider,
    },
    activeContainer: {
        borderColor: COLORS.primary,
        backgroundColor: COLORS.transparentGold,
    },
    artwork: {
        width: 48,
        height: 48,
        borderRadius: BORDER_RADIUS.sm,
        marginRight: SPACING.md,
    },
    placeholderArtwork: {
        backgroundColor: COLORS.background,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1,
        borderColor: COLORS.divider,
    },
    info: {
        flex: 1,
        marginRight: SPACING.sm,
    },
    title: {
        color: COLORS.textPrimary,
        fontSize: 15,
        fontWeight: '600',
        marginBottom: 2,
    },
    activeTitle: {
        color: COLORS.accent,
    },
    artist: {
        color: COLORS.textSecondary,
        fontSize: 12,
    },
    duration: {
        color: COLORS.textSecondary,
        fontSize: 12,
    },
});

export default TrackListItem;
