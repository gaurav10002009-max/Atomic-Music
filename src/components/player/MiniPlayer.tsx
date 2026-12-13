import React from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { Music, Pause, Play, SkipForward } from 'lucide-react-native';
import { useAudioPlayer } from '../../hooks/useAudioPlayer';
import { useTheme } from '../../hooks/useTheme';
import { usePlayerStore } from '../../store/playerStore';

/** Detached floating pill: solid theme.surface, soft elevation shadow, no blur. */
const MiniPlayer: React.FC = () => {
    const theme = useTheme();
    const { currentTrack, isPlaying, togglePlayPause, skipToNext } = useAudioPlayer();

    if (!currentTrack) return null;

    return (
        <View style={styles.wrap}>
            <Pressable
                onPress={() => usePlayerStore.getState().setPlayerExpanded(true)}
                style={[
                    styles.pill,
                    { backgroundColor: theme.surface, borderColor: theme.divider },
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
                            <Pause size={24} color={theme.textPrimary} fill={theme.textPrimary} />
                        ) : (
                            <Play size={24} color={theme.textPrimary} fill={theme.textPrimary} />
                        )}
                    </Pressable>
                    <Pressable onPress={skipToNext} style={styles.controlBtn} hitSlop={8}>
                        <SkipForward size={24} color={theme.textPrimary} fill={theme.textPrimary} />
                    </Pressable>
                </View>
            </Pressable>
        </View>
    );
};

const styles = StyleSheet.create({
    wrap: {
        paddingHorizontal: 12,
        paddingBottom: 8,
    },
    pill: {
        height: 64,
        borderRadius: 32,
        flexDirection: 'row',
        alignItems: 'center',
        paddingLeft: 9,
        paddingRight: 8,
        gap: 12,
        borderWidth: StyleSheet.hairlineWidth,
        elevation: 8,
        shadowColor: '#000000',
        shadowOpacity: 0.28,
        shadowRadius: 12,
        shadowOffset: { width: 0, height: 4 },
    },
    art: { width: 46, height: 46, borderRadius: 23 },
    placeholder: { alignItems: 'center', justifyContent: 'center' },
    meta: { flex: 1 },
    title: { fontSize: 15, fontWeight: '700' },
    artist: { fontSize: 13, marginTop: 1 },
    controls: { flexDirection: 'row', alignItems: 'center', gap: 2 },
    controlBtn: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center' },
});

export default MiniPlayer;
