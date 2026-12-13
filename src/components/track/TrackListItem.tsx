import React from 'react';
import { Image, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Music } from 'lucide-react-native';
import { BORDER_RADIUS, COLORS, SPACING } from '../../config/theme';
import { useTheme } from '../../hooks/useTheme';
import { UnifiedTrack } from '../../providers/types';
import { formatTime } from '../../utils/text';

interface TrackListItemProps {
    track: UnifiedTrack;
    isActive?: boolean;
    onPress: (track: UnifiedTrack) => void;
    rightElement?: React.ReactNode;
}

const TrackListItem: React.FC<TrackListItemProps> = ({ track, isActive, onPress, rightElement }) => {
    const theme = useTheme();
    return (
        <TouchableOpacity style={styles.container} onPress={() => onPress(track)} activeOpacity={0.6}>
            {track.artworkUrl ? (
                <Image source={{ uri: track.artworkUrl }} style={styles.artwork} />
            ) : (
                <View style={[styles.artwork, styles.placeholder]}>
                    <Music size={20} color={COLORS.textSecondary} />
                </View>
            )}
            <View style={styles.info}>
                <Text style={[styles.title, isActive && { color: theme.accent }]} numberOfLines={1}>
                    {track.title}
                </Text>
                <Text style={styles.artist} numberOfLines={1}>
                    {track.artist}
                    {track.album ? ` \u2022 ${track.album}` : ''}
                </Text>
            </View>
            {rightElement ?? (
                track.duration > 0 ? <Text style={styles.duration}>{formatTime(track.duration)}</Text> : null
            )}
        </TouchableOpacity>
    );
};

const styles = StyleSheet.create({
    container: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 8,
        gap: SPACING.md - 2,
    },
    artwork: {
        width: 54,
        height: 54,
        borderRadius: BORDER_RADIUS.sm,
        backgroundColor: COLORS.surface,
    },
    placeholder: {
        alignItems: 'center',
        justifyContent: 'center',
    },
    info: {
        flex: 1,
    },
    title: {
        color: COLORS.textPrimary,
        fontSize: 16,
        fontWeight: '600',
        marginBottom: 2,
    },
    artist: {
        color: COLORS.textSecondary,
        fontSize: 14,
    },
    duration: {
        color: COLORS.textTertiary,
        fontSize: 13,
    },
});

export default TrackListItem;
