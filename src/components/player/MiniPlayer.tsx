import React, { useMemo, useRef } from 'react';
import { Animated, Image, PanResponder, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Music, Pause, Play, SkipForward } from 'lucide-react-native';
import { useAudioPlayer } from '../../hooks/useAudioPlayer';
import { useTheme } from '../../hooks/useTheme';
import { usePlayerStore } from '../../store/playerStore';
import { tapHaptic } from '../../utils/haptics';

const SWIPE_DISTANCE = 72;
const SWIPE_VELOCITY = 0.55;

/** Detached floating pill: solid theme.surface, soft elevation shadow, no blur. Swipe left/right = next/previous. */
const MiniPlayer: React.FC = () => {
    const theme = useTheme();
    const { width } = useWindowDimensions();
    const { currentTrack, isPlaying, togglePlayPause, skipToNext, skipToPrevious } = useAudioPlayer();

    const translateX = useRef(new Animated.Value(0)).current;
    const opacity = useRef(new Animated.Value(1)).current;

    // Latest skip functions for the (created-once) pan responder.
    const actions = useRef({ skipToNext, skipToPrevious });
    actions.current = { skipToNext, skipToPrevious };

    const responder = useMemo(() => {
        const springBack = () =>
            Animated.parallel([
                Animated.spring(translateX, {
                    toValue: 0,
                    stiffness: 260,
                    damping: 24,
                    mass: 1,
                    useNativeDriver: true,
                }),
                Animated.timing(opacity, { toValue: 1, duration: 120, useNativeDriver: true }),
            ]).start();

        const commit = (direction: 'next' | 'previous') => {
            const out = direction === 'next' ? -width * 0.45 : width * 0.45;
            tapHaptic();
            Animated.parallel([
                Animated.timing(translateX, { toValue: out, duration: 110, useNativeDriver: true }),
                Animated.timing(opacity, { toValue: 0, duration: 110, useNativeDriver: true }),
            ]).start(() => {
                void (direction === 'next' ? actions.current.skipToNext() : actions.current.skipToPrevious());
                // The new track slides in from the opposite side.
                translateX.setValue(-out * 0.5);
                Animated.parallel([
                    Animated.spring(translateX, {
                        toValue: 0,
                        stiffness: 240,
                        damping: 22,
                        mass: 1,
                        useNativeDriver: true,
                    }),
                    Animated.timing(opacity, { toValue: 1, duration: 160, useNativeDriver: true }),
                ]).start();
            });
        };

        return PanResponder.create({
            onStartShouldSetPanResponder: () => false,
            onMoveShouldSetPanResponder: (_e, g) => Math.abs(g.dx) > 10 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
            onPanResponderTerminationRequest: () => false,
            onPanResponderMove: (_e, g) => {
                translateX.setValue(g.dx * 0.7);
                opacity.setValue(1 - Math.min(Math.abs(g.dx) / (width * 0.8), 0.6));
            },
            onPanResponderRelease: (_e, g) => {
                if (g.dx <= -SWIPE_DISTANCE || (g.vx < -SWIPE_VELOCITY && g.dx < -24)) commit('next');
                else if (g.dx >= SWIPE_DISTANCE || (g.vx > SWIPE_VELOCITY && g.dx > 24)) commit('previous');
                else springBack();
            },
            onPanResponderTerminate: springBack,
        });
    }, [translateX, opacity, width]);

    if (!currentTrack) return null;

    return (
        <View style={styles.wrap}>
            <Animated.View style={{ opacity, transform: [{ translateX }] }} {...responder.panHandlers}>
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
                        <Pressable
                            onPress={() => {
                                tapHaptic();
                                void togglePlayPause();
                            }}
                            style={styles.controlBtn}
                            hitSlop={8}
                        >
                            {isPlaying ? (
                                <Pause size={24} color={theme.textPrimary} fill={theme.textPrimary} />
                            ) : (
                                <Play size={24} color={theme.textPrimary} fill={theme.textPrimary} />
                            )}
                        </Pressable>
                        <Pressable
                            onPress={() => {
                                tapHaptic();
                                void skipToNext();
                            }}
                            style={styles.controlBtn}
                            hitSlop={8}
                        >
                            <SkipForward size={24} color={theme.textPrimary} fill={theme.textPrimary} />
                        </Pressable>
                    </View>
                </Pressable>
            </Animated.View>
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
