import React from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { CheckCircle2, MoreHorizontal, Music } from 'lucide-react-native';
import { useTheme } from '../../hooks/useTheme';
import { UnifiedTrack } from '../../providers/types';

interface Props {
    track: UnifiedTrack;
    isActive?: boolean;
    isDownloaded?: boolean;
    onPress: (track: UnifiedTrack) => void;
    onMorePress?: (track: UnifiedTrack) => void;
}

/** Solid, flat track row with a trailing `...` button that opens the track action sheet. */
const TrackRow: React.FC<Props> = ({ track, isActive, isDownloaded, onPress, onMorePress }) => {
    const theme = useTheme();
    return (
        <Pressable
            style={[styles.row, { borderBottomColor: theme.divider }]}
            onPress={() => onPress(track)}
            onLongPress={onMorePress ? () => onMorePress(track) : undefined}
        >
            {track.artworkUrl ? (
                <Image source={{ uri: track.artworkUrl }} style={[styles.art, { backgroundColor: theme.surface }]} />
            ) : (
                <View style={[styles.art, styles.center, { backgroundColor: theme.surface }]}>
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
                <Text style={[styles.artist, { color: theme.textSecondary }]} numberOfLines={1}>
                    {track.artist}
                </Text>
            </View>
            {isDownloaded ? <CheckCircle2 size={16} color={theme.textSecondary} /> : null}
            {onMorePress ? (
                <Pressable onPress={() => onMorePress(track)} style={styles.more} hitSlop={8}>
                    <MoreHorizontal size={22} color={theme.textSecondary} />
                </Pressable>
            ) : null}
        </Pressable>
    );
};

const styles = StyleSheet.create({
    row: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        paddingVertical: 9,
        borderBottomWidth: StyleSheet.hairlineWidth,
    },
    art: { width: 52, height: 52, borderRadius: 8 },
    center: { alignItems: 'center', justifyContent: 'center' },
    meta: { flex: 1 },
    title: { fontSize: 16, fontWeight: '600' },
    artist: { fontSize: 14, marginTop: 2 },
    more: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
});

export default TrackRow;
