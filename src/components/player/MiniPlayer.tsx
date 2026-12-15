import React, { useMemo, useRef } from 'react';
import { Animated, Image, PanResponder, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Music, Pause, Play, SkipForward } from 'lucide-react-native';
import { useAudioPlayer } from '../../hooks/useAudioPlayer';
import { useTheme } from '../../hooks/useTheme';
import { usePlayerStore } from '../../store/playerStore';
import { tapHaptic } from '../../utils/haptics';

const SWIPE_DISTANCE = 72;
const SWIPE_VELOCITY = 0.55;

/** Floating pill: 56px tall, solid themed surface, 1px border, no blur. Swipe left = next, right = previous. */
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
                    style={[styles.pill, { backgroundColor: theme.surface, borderColor: theme.divider }]}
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

                    <Text style={[styles.title, { color: theme.textPrimary }]} numberOfLines={1}>
                        {currentTrack.title}
                    </Text>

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
                                <Pause size={22} color={theme.textPrimary} fill={theme.textPrimary} />
                            ) : (
                                <Play size={22} color={theme.textPrimary} fill={theme.textPrimary} />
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
                            <SkipForward size={22} color={theme.textPrimary} fill={theme.textPrimary} />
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
        height: 56,
        borderRadius: 16,
        flexDirection: 'row',
        alignItems: 'center',
        paddingLeft: 8,
        paddingRight: 16,
        gap: 12,
        borderWidth: 1,
        elevation: 6,
        shadowColor: '#000000',
        shadowOpacity: 0.2,
        shadowRadius: 10,
        shadowOffset: { width: 0, height: 3 },
    },
    art: { width: 40, height: 40, borderRadius: 6 },
    placeholder: { alignItems: 'center', justifyContent: 'center' },
    title: { flex: 1, fontSize: 15, fontWeight: '700' },
    controls: { flexDirection: 'row', alignItems: 'center', gap: 16 },
    controlBtn: { width: 28, height: 40, alignItems: 'center', justifyContent: 'center' },
});

export default MiniPlayer;
