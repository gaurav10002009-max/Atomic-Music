import React from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { CheckCircle2, Download, Music, Trash2 } from 'lucide-react-native';
import { BORDER_RADIUS } from '../../config/theme';
import { useTheme } from '../../hooks/useTheme';
import { UnifiedTrack } from '../../providers/types';
import { formatTime } from '../../utils/text';

interface TrackListItemProps {
    track: UnifiedTrack;
    isActive?: boolean;
    onPress: (track: UnifiedTrack) => void;
    isDownloaded?: boolean;
    onDownloadPress?: (track: UnifiedTrack) => void;
    onRemovePress?: (track: UnifiedTrack) => void;
}

const TrackListItem: React.FC<TrackListItemProps> = ({
    track,
    isActive = false,
    onPress,
    isDownloaded = false,
    onDownloadPress,
    onRemovePress,
}) => {
    const theme = useTheme();

    return (
        <Pressable
            onPress={() => onPress(track)}
            style={({ pressed }) => [
                styles.row,
                { borderBottomColor: theme.divider, opacity: pressed ? 0.72 : 1 },
            ]}
        >
            {track.artworkUrl ? (
                <Image
                    source={{ uri: track.artworkUrl }}
                    style={[styles.art, { backgroundColor: theme.surface }]}
                />
            ) : (
                <View style={[styles.art, styles.placeholder, { backgroundColor: theme.surface }]}>
                    <Music size={20} color={theme.textSecondary} />
                </View>
            )}
            <View style={styles.meta}>
                <Text
                    style={[styles.title, { color: isActive ? theme.accent : theme.textPrimary }]}
                    numberOfLines={1}
                >
                    {track.title}
                </Text>
                <Text style={[styles.subtitle, { color: theme.textSecondary }]} numberOfLines={1}>
                    {track.artist}
                    {track.duration > 0 ? ` • ${formatTime(track.duration)}` : ''}
                </Text>
            </View>
            {onRemovePress ? (
                <Pressable onPress={() => onRemovePress(track)} style={styles.actionBtn} hitSlop={8}>
                    <Trash2 size={18} color={theme.textSecondary} />
                </Pressable>
            ) : onDownloadPress ? (
                <Pressable onPress={() => onDownloadPress(track)} style={styles.actionBtn} hitSlop={8}>
                    {isDownloaded || track.isOffline ? (
                        <CheckCircle2 size={18} color={theme.accent} />
                    ) : (
                        <Download size={18} color={theme.textSecondary} />
                    )}
                </Pressable>
            ) : null}
        </Pressable>
    );
};

const styles = StyleSheet.create({
    row: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 10,
        gap: 12,
        borderBottomWidth: StyleSheet.hairlineWidth,
    },
    art: {
        width: 52,
        height: 52,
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
        fontSize: 16,
        fontWeight: '600',
    },
    subtitle: {
        fontSize: 13,
        marginTop: 2,
    },
    actionBtn: {
        width: 36,
        height: 36,
        alignItems: 'center',
        justifyContent: 'center',
    },
});

export default TrackListItem;
