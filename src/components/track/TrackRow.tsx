import React, { useEffect, useMemo, useRef } from 'react';
import { Animated, Image, PanResponder, Pressable, StyleSheet, Text, View } from 'react-native';
import { CheckCircle2, ListPlus, MoreHorizontal, Music } from 'lucide-react-native';
import { useTheme } from '../../hooks/useTheme';
import { UnifiedTrack } from '../../providers/types';
import { tapHaptic } from '../../utils/haptics';

interface Props {
    track: UnifiedTrack;
    isActive?: boolean;
    isDownloaded?: boolean;
    onPress: (track: UnifiedTrack) => void;
    onMorePress?: (track: UnifiedTrack) => void;
    /** Spotify-style swipe-right gesture. When given, dragging the row right past the threshold fires it. */
    onSwipeRight?: (track: UnifiedTrack) => void;
}

const SWIPE_TRIGGER = 72;
const SWIPE_MAX = 112;

/** Solid, flat track row with a trailing `...` button that opens the track action sheet. */
const TrackRow: React.FC<Props> = ({ track, isActive, isDownloaded, onPress, onMorePress, onSwipeRight }) => {
    const theme = useTheme();
    const translateX = useRef(new Animated.Value(0)).current;
    const armedRef = useRef(false);

    // Latest props for the (created-once) pan responder.
    const latest = useRef({ track, onSwipeRight });
    latest.current = { track, onSwipeRight };

    const swipeEnabled = Boolean(onSwipeRight);

    useEffect(() => {
        if (!swipeEnabled) translateX.setValue(0);
    }, [swipeEnabled, translateX]);

    const responder = useMemo(() => {
        const settle = () =>
            Animated.spring(translateX, {
                toValue: 0,
                stiffness: 260,
                damping: 24,
                mass: 1,
                useNativeDriver: true,
            }).start();

        return PanResponder.create({
            onStartShouldSetPanResponder: () => false,
            onMoveShouldSetPanResponder: (_e, g) =>
                latest.current.onSwipeRight !== undefined && g.dx > 10 && Math.abs(g.dx) > Math.abs(g.dy) * 2,
            onPanResponderTerminationRequest: () => false,
            onPanResponderGrant: () => {
                armedRef.current = false;
            },
            onPanResponderMove: (_e, g) => {
                const dx = Math.max(0, g.dx);
                // Rubber-band past the trigger distance.
                const eased = dx <= SWIPE_TRIGGER ? dx : SWIPE_TRIGGER + (dx - SWIPE_TRIGGER) * 0.35;
                translateX.setValue(Math.min(eased, SWIPE_MAX));
                const armed = dx >= SWIPE_TRIGGER;
                if (armed !== armedRef.current) {
                    armedRef.current = armed;
                    if (armed) tapHaptic();
                }
            },
            onPanResponderRelease: (_e, g) => {
                const fire = g.dx >= SWIPE_TRIGGER || (g.vx > 0.9 && g.dx > 36);
                if (fire) latest.current.onSwipeRight?.(latest.current.track);
                armedRef.current = false;
                settle();
            },
            onPanResponderTerminate: () => {
                armedRef.current = false;
                settle();
            },
        });
    }, [translateX]);

    const revealOpacity = translateX.interpolate({
        inputRange: [0, 24, SWIPE_TRIGGER],
        outputRange: [0, 0.6, 1],
        extrapolate: 'clamp',
    });

    const body = (
        <>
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
        </>
    );

    if (!swipeEnabled) {
        return (
            <Pressable
                style={[styles.row, styles.rowBorder, { borderBottomColor: theme.divider }]}
                onPress={() => onPress(track)}
                onLongPress={onMorePress ? () => onMorePress(track) : undefined}
            >
                {body}
            </Pressable>
        );
    }

    return (
        <View style={[styles.swipeWrap, { borderBottomColor: theme.divider }]}>
            <Animated.View style={[styles.reveal, { backgroundColor: theme.accent, opacity: revealOpacity }]}>
                <ListPlus size={22} color="#FFFFFF" />
                <Text style={styles.revealText}>Play Next</Text>
            </Animated.View>
            <Animated.View
                style={{ backgroundColor: theme.background, transform: [{ translateX }] }}
                {...responder.panHandlers}
            >
                <Pressable
                    style={styles.row}
                    onPress={() => onPress(track)}
                    onLongPress={onMorePress ? () => onMorePress(track) : undefined}
                >
                    {body}
                </Pressable>
            </Animated.View>
        </View>
    );
};

const styles = StyleSheet.create({
    row: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        paddingVertical: 9,
    },
    rowBorder: { borderBottomWidth: StyleSheet.hairlineWidth },
    swipeWrap: { borderBottomWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
    reveal: {
        ...StyleSheet.absoluteFillObject,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        paddingLeft: 18,
    },
    revealText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
    art: { width: 52, height: 52, borderRadius: 8 },
    center: { alignItems: 'center', justifyContent: 'center' },
    meta: { flex: 1 },
    title: { fontSize: 16, fontWeight: '600' },
    artist: { fontSize: 14, marginTop: 2 },
    more: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
});

export default React.memo(TrackRow);
