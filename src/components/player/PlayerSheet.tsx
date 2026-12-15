import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
    Animated,
    BackHandler,
    Easing,
    FlatList,
    Image,
    PanResponder,
    Pressable,
    StatusBar,
    StyleSheet,
    Text,
    View,
    useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
    Infinity as InfinityIcon,
    ListMusic,
    MoreHorizontal,
    Moon,
    Music,
    Pause,
    Play,
    Quote,
    Repeat,
    Repeat1,
    Shuffle,
    SkipBack,
    SkipForward,
    Star,
} from 'lucide-react-native';
import LeftAlignedLyricsView from '../lyrics/LeftAlignedLyricsView';
import SleepTimerModal from './SleepTimerModal';
import { useTrackActionSheet } from '../track/TrackActionSheet';
import { isFavorite, toggleFavorite } from '../../db/queries/playlists';
import { useAudioPlayer, usePlaybackProgress } from '../../hooks/useAudioPlayer';
import { useSleepTimer } from '../../hooks/useSleepTimer';
import { useSyncedLyrics } from '../../hooks/useSyncedLyrics';
import { useTheme } from '../../hooks/useTheme';
import { useExtraPrefsStore } from '../../store/extraPreferencesStore';
import { usePlayerStore } from '../../store/playerStore';
import { usePreferencesStore } from '../../store/preferencesStore';
import { tapHaptic } from '../../utils/haptics';
import { formatTime } from '../../utils/text';

type Panel = 'art' | 'lyrics' | 'queue';

interface PlayerSheetProps {
    /** Called when the artist name is tapped. Wire this to the ArtistScreen route once it exists. */
    onArtistPress?: (artist: string) => void;
}

const APPLE_RED = '#FA243C';
const GRABBER_COLOR = '#555558';
const SCRUB_LOCK_MS = 300;
const TRACK_REST = 4;
const TRACK_ACTIVE = 9;

const closePlayer = () => usePlayerStore.getState().setPlayerExpanded(false);

const clamp = (val: number, min: number, max: number) => Math.max(min, Math.min(max, val));

const springBack = (value: Animated.Value) =>
    Animated.spring(value, { toValue: 0, stiffness: 260, damping: 26, mass: 1, useNativeDriver: true }).start();

const PlayerContent: React.FC<{ translateY: Animated.Value; onArtistPress?: (artist: string) => void }> = ({
    translateY,
    onArtistPress,
}) => {
    const theme = useTheme();
    const insets = useSafeAreaInsets();
    const { width } = useWindowDimensions();
    const {
        currentTrack,
        isPlaying,
        queue,
        queueIndex,
        repeatMode,
        togglePlayPause,
        skipToNext,
        skipToPrevious,
        seekTo,
        cycleRepeatMode,
        shuffleUpNext,
        skipToQueueIndex,
    } = useAudioPlayer();
    const isShuffled = usePlayerStore((s) => s.isShuffled);
    const { position, duration } = usePlaybackProgress(250);
    const { activeOption, setSleepTimer } = useSleepTimer();

    const [panel, setPanel] = useState<Panel>('art');
    const [favorited, setFavorited] = useState(false);
    const { openSheet, sheet } = useTrackActionSheet();
    const autoplay = useExtraPrefsStore((st) => st.autoplay);
    const setAutoplay = useExtraPrefsStore((st) => st.setAutoplay);
    const audioQuality = usePreferencesStore((st) => st.audioQuality);
    const [timerVisible, setTimerVisible] = useState(false);

    // Scrub lock: while true, usePlaybackProgress() is ignored and the finger drives fill + timestamps.
    const [scrubLock, setScrubLock] = useState(false);
    const [dragPosition, setDragPosition] = useState(0);
    const barWidthRef = useRef(1);
    const durationRef = useRef(0);
    const grantPositionRef = useRef(0);
    const dragPositionRef = useRef(0);
    const unlockTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const lastRatioRef = useRef(0);

    const trackHeight = useRef(new Animated.Value(TRACK_REST)).current;
    const fillRatio = useRef(new Animated.Value(0)).current;

    durationRef.current = duration;

    const seekToRef = useRef(seekTo);
    seekToRef.current = seekTo;

    useEffect(() => {
        return () => {
            if (unlockTimerRef.current) clearTimeout(unlockTimerRef.current);
        };
    }, []);

    const artScale = useRef(new Animated.Value(isPlaying ? 1 : 0.84)).current;
    useEffect(() => {
        Animated.spring(artScale, {
            toValue: isPlaying ? 1 : 0.84,
            stiffness: 210,
            damping: 15,
            mass: 0.9,
            useNativeDriver: true,
        }).start();
    }, [isPlaying, artScale]);

    // Stable lyric-tap handler (the lyric rows are memoised): tap a line -> seek to its timestamp.
    const handleSeekToMs = useCallback((ms: number) => {
        void seekToRef.current(ms / 1000);
    }, []);

    const displayPosition = scrubLock ? dragPosition : position;
    const { syncedLines, plainLyrics, activeLineIndex, loading } = useSyncedLyrics(
        panel === 'lyrics' ? currentTrack : null,
        displayPosition
    );

    // Playback -> fill. Skipped entirely while the scrub lock is held so the bar never fights the finger.
    useEffect(() => {
        if (scrubLock) return;
        const target = duration > 0 ? clamp(position / duration, 0, 1) : 0;
        fillRatio.stopAnimation();
        if (Math.abs(target - lastRatioRef.current) > 0.05) {
            fillRatio.setValue(target);
        } else {
            Animated.timing(fillRatio, {
                toValue: target,
                duration: 250,
                easing: Easing.linear,
                useNativeDriver: false,
            }).start();
        }
        lastRatioRef.current = target;
    }, [position, duration, scrubLock, fillRatio]);

    const trackId = currentTrack?.id;
    useEffect(() => {
        let active = true;
        if (!trackId) {
            setFavorited(false);
            return;
        }
        isFavorite(trackId).then((res) => active && setFavorited(res)).catch(() => undefined);
        return () => {
            active = false;
        };
    }, [trackId]);

    const dragResponder = useMemo(
        () =>
            PanResponder.create({
                onStartShouldSetPanResponder: () => false,
                onMoveShouldSetPanResponder: (_e, g) => g.dy > 6 && Math.abs(g.dy) > Math.abs(g.dx) * 1.2,
                onPanResponderTerminationRequest: () => false,
                onPanResponderMove: (_e, g) => {
                    // Slight resistance so the sheet feels attached to the finger, not teleporting.
                    translateY.setValue(g.dy > 0 ? g.dy * 0.92 : 0);
                },
                onPanResponderRelease: (_e, g) => {
                    if (g.dy > 110 || g.vy > 0.9) closePlayer();
                    else springBack(translateY);
                },
                onPanResponderTerminate: () => springBack(translateY),
            }),
        [translateY]
    );

    const seekResponder = useMemo(() => {
        const growTrack = (to: number) =>
            Animated.timing(trackHeight, {
                toValue: to,
                duration: 140,
                easing: Easing.out(Easing.cubic),
                useNativeDriver: false,
            }).start();

        const releaseLockLater = () => {
            if (unlockTimerRef.current) clearTimeout(unlockTimerRef.current);
            unlockTimerRef.current = setTimeout(() => {
                unlockTimerRef.current = null;
                setScrubLock(false);
            }, SCRUB_LOCK_MS);
        };

        return PanResponder.create({
            onStartShouldSetPanResponder: () => durationRef.current > 0,
            onMoveShouldSetPanResponder: () => durationRef.current > 0,
            onPanResponderTerminationRequest: () => false,
            onPanResponderGrant: (evt) => {
                if (unlockTimerRef.current) {
                    clearTimeout(unlockTimerRef.current);
                    unlockTimerRef.current = null;
                }
                const d = durationRef.current;
                if (d <= 0) return;
                const ratio = clamp(evt.nativeEvent.locationX / barWidthRef.current, 0, 1);
                const target = ratio * d;
                grantPositionRef.current = target;
                dragPositionRef.current = target;
                fillRatio.stopAnimation();
                fillRatio.setValue(ratio);
                lastRatioRef.current = ratio;
                setScrubLock(true);
                setDragPosition(target);
                growTrack(TRACK_ACTIVE);
            },
            onPanResponderMove: (_evt, g) => {
                const d = durationRef.current;
                if (d <= 0) return;
                const deltaSec = (g.dx / barWidthRef.current) * d;
                const target = clamp(grantPositionRef.current + deltaSec, 0, d);
                const ratio = target / d;
                dragPositionRef.current = target;
                lastRatioRef.current = ratio;
                fillRatio.setValue(ratio);
                setDragPosition(target);
            },
            onPanResponderRelease: () => {
                void seekToRef.current(dragPositionRef.current);
                growTrack(TRACK_REST);
                releaseLockLater();
            },
            onPanResponderTerminate: () => {
                growTrack(TRACK_REST);
                releaseLockLater();
            },
        });
    }, [trackHeight, fillRatio]);

    const handleFavorite = async () => {
        if (!currentTrack) return;
        tapHaptic();
        setFavorited(await toggleFavorite(currentTrack));
    };

    const artSize = Math.min(width - 64, 340);
    const toggle = (p: Panel) => setPanel((prev) => (prev === p ? 'art' : p));
    const lyricsMode = panel === 'lyrics';
    const bitrate = audioQuality === 'high' && currentTrack?.hasHighQuality !== false ? '320' : '160';
    const chipBg = theme.isDark ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.06)';

    const trackRadius = trackHeight.interpolate({
        inputRange: [TRACK_REST, TRACK_ACTIVE],
        outputRange: [TRACK_REST / 2, TRACK_ACTIVE / 2],
        extrapolate: 'clamp',
    });
    const fillWidth = fillRatio.interpolate({
        inputRange: [0, 1],
        outputRange: ['0%', '100%'],
        extrapolate: 'clamp',
    });

    return (
        <View style={[styles.root, { backgroundColor: theme.background }]}>
            <StatusBar barStyle={theme.statusBarStyle} />
            <View style={{ flex: 1, paddingTop: insets.top, paddingBottom: Math.max(insets.bottom, 16) }}>
                <View style={styles.grabberRow} {...dragResponder.panHandlers}>
                    <Pressable onPress={closePlayer} hitSlop={{ top: 12, bottom: 12, left: 40, right: 40 }}>
                        <View style={styles.grabber} />
                    </Pressable>
                </View>

                {lyricsMode ? (
                    <View style={styles.lyricsTopBar}>
                        <Pressable onPress={() => toggle('lyrics')} hitSlop={6}>
                            {currentTrack?.artworkUrl ? (
                                <Image
                                    source={{ uri: currentTrack.artworkUrl }}
                                    style={[styles.lyricsArt, { backgroundColor: theme.surface }]}
                                />
                            ) : (
                                <View style={[styles.lyricsArt, styles.artPlaceholder, { backgroundColor: theme.surface }]}>
                                    <Music size={20} color={theme.textSecondary} />
                                </View>
                            )}
                        </Pressable>
                        <View style={styles.flex}>
                            <Text style={[styles.lyricsTitle, { color: theme.textPrimary }]} numberOfLines={1}>
                                {currentTrack?.title ?? 'Not Playing'}
                            </Text>
                            <Text style={[styles.lyricsArtist, { color: theme.textSecondary }]} numberOfLines={1}>
                                {currentTrack?.artist ?? ''}
                            </Text>
                        </View>
                        <Pressable
                            onPress={() => currentTrack && openSheet(currentTrack)}
                            style={[styles.circleButton, { backgroundColor: chipBg }]}
                            hitSlop={8}
                        >
                            <MoreHorizontal size={18} color={theme.textPrimary} />
                        </Pressable>
                    </View>
                ) : null}

                <View style={[styles.panel, lyricsMode ? styles.panelLyrics : undefined]}>
                    {panel === 'art' && (
                        <View style={styles.artWrap} {...dragResponder.panHandlers}>
                            <Animated.View
                                style={[
                                    styles.artShadow,
                                    {
                                        width: artSize,
                                        height: artSize,
                                        backgroundColor: theme.surface,
                                        transform: [{ scale: artScale }],
                                    },
                                ]}
                            >
                                {currentTrack?.artworkUrl ? (
                                    <Image
                                        source={{ uri: currentTrack.artworkUrl }}
                                        style={[
                                            styles.art,
                                            { width: artSize, height: artSize, backgroundColor: theme.surface },
                                        ]}
                                    />
                                ) : (
                                    <View
                                        style={[
                                            styles.art,
                                            styles.artPlaceholder,
                                            { width: artSize, height: artSize, backgroundColor: theme.surface },
                                        ]}
                                    >
                                        <Music size={72} color={theme.textSecondary} />
                                    </View>
                                )}
                            </Animated.View>
                        </View>
                    )}
                    {panel === 'lyrics' && (
                        <LeftAlignedLyricsView
                            syncedLines={syncedLines}
                            plainLyrics={plainLyrics}
                            activeLineIndex={activeLineIndex}
                            loading={loading}
                            onSeekToMs={handleSeekToMs}
                        />
                    )}
                    {panel === 'queue' && (
                        <FlatList
                            data={queue}
                            keyExtractor={(item, i) => `${item.id}-${i}`}
                            showsVerticalScrollIndicator={false}
                            ListHeaderComponent={
                                <View>
                                    <View style={styles.queuePills}>
                                        <Pressable
                                            style={[
                                                styles.queuePill,
                                                { backgroundColor: isShuffled ? APPLE_RED : theme.surface },
                                            ]}
                                            onPress={() => {
                                                tapHaptic();
                                                void shuffleUpNext();
                                            }}
                                        >
                                            <Shuffle size={18} color={isShuffled ? '#FFFFFF' : theme.textPrimary} />
                                        </Pressable>
                                        <Pressable
                                            style={[
                                                styles.queuePill,
                                                { backgroundColor: repeatMode !== 'off' ? APPLE_RED : theme.surface },
                                            ]}
                                            onPress={() => {
                                                tapHaptic();
                                                void cycleRepeatMode();
                                            }}
                                        >
                                            {repeatMode === 'track' ? (
                                                <Repeat1 size={18} color="#FFFFFF" />
                                            ) : (
                                                <Repeat
                                                    size={18}
                                                    color={repeatMode === 'queue' ? '#FFFFFF' : theme.textPrimary}
                                                />
                                            )}
                                        </Pressable>
                                        <Pressable
                                            style={[
                                                styles.queuePill,
                                                { backgroundColor: autoplay ? APPLE_RED : theme.surface },
                                            ]}
                                            onPress={() => {
                                                tapHaptic();
                                                setAutoplay(!autoplay); // same persisted flag as Settings > Autoplay
                                            }}
                                        >
                                            <InfinityIcon size={20} color={autoplay ? '#FFFFFF' : theme.textPrimary} />
                                        </Pressable>
                                    </View>
                                    <Text style={[styles.queueHeader, { color: theme.textPrimary }]}>Playing Next</Text>
                                </View>
                            }
                            renderItem={({ item, index }) => (
                                <Pressable
                                    style={[styles.queueRow, { borderBottomColor: theme.divider }]}
                                    onPress={() => {
                                        tapHaptic();
                                        void skipToQueueIndex(index);
                                    }}
                                >
                                    {item.artworkUrl ? (
                                        <Image
                                            source={{ uri: item.artworkUrl }}
                                            style={[styles.queueArt, { backgroundColor: theme.surface }]}
                                        />
                                    ) : (
                                        <View style={[styles.queueArt, styles.artPlaceholder, { backgroundColor: theme.surface }]}>
                                            <Music size={18} color={theme.textSecondary} />
                                        </View>
                                    )}
                                    <View style={styles.flex}>
                                        <Text
                                            style={[
                                                styles.queueTitle,
                                                { color: index === queueIndex ? APPLE_RED : theme.textPrimary },
                                            ]}
                                            numberOfLines={1}
                                        >
                                            {item.title}
                                        </Text>
                                        <Text style={[styles.queueArtist, { color: theme.textSecondary }]} numberOfLines={1}>
                                            {item.artist}
                                        </Text>
                                    </View>
                                    <Pressable
                                        onPress={() => {
                                            tapHaptic();
                                            openSheet(item);
                                        }}
                                        hitSlop={8}
                                        style={styles.queueMore}
                                    >
                                        <MoreHorizontal size={20} color={theme.textSecondary} />
                                    </Pressable>
                                </Pressable>
                            )}
                        />
                    )}
                </View>

                {!lyricsMode && (
                    <View style={styles.metaRow}>
                        <View style={styles.flex}>
                            <Text style={[styles.title, { color: theme.textPrimary }]} numberOfLines={1}>
                                {currentTrack?.title ?? 'Not Playing'}
                            </Text>
                            <Pressable
                                style={styles.artistPress}
                                disabled={!currentTrack?.artist}
                                onPress={() => {
                                    if (currentTrack?.artist && onArtistPress) {
                                        tapHaptic();
                                        onArtistPress(currentTrack.artist);
                                    }
                                }}
                            >
                                <Text style={[styles.artist, { color: theme.textSecondary }]} numberOfLines={1}>
                                    {currentTrack?.artist ?? ''}
                                </Text>
                            </Pressable>
                        </View>
                        <Pressable
                            onPress={handleFavorite}
                            style={[styles.circleButton, { backgroundColor: chipBg }]}
                            hitSlop={8}
                        >
                            <Star
                                size={18}
                                color={favorited ? APPLE_RED : theme.textPrimary}
                                fill={favorited ? APPLE_RED : 'transparent'}
                            />
                        </Pressable>
                        <Pressable
                            onPress={() => currentTrack && openSheet(currentTrack)}
                            style={[styles.circleButton, { backgroundColor: chipBg }]}
                            hitSlop={8}
                        >
                            <MoreHorizontal size={18} color={theme.textPrimary} />
                        </Pressable>
                    </View>
                )}

                <View style={styles.progressWrap}>
                    <View
                        style={styles.progressHit}
                        onLayout={(e) => {
                            barWidthRef.current = Math.max(1, e.nativeEvent.layout.width);
                        }}
                        {...seekResponder.panHandlers}
                    >
                        <Animated.View
                            pointerEvents="none"
                            style={[
                                styles.progressTrack,
                                {
                                    height: trackHeight,
                                    borderRadius: trackRadius,
                                    backgroundColor: theme.surfaceElevated,
                                },
                            ]}
                        >
                            <Animated.View
                                style={[styles.progressFill, { width: fillWidth, backgroundColor: theme.textPrimary }]}
                            />
                        </Animated.View>
                    </View>
                    <View style={styles.timeRow}>
                        <Text style={[styles.time, { color: theme.textSecondary }]}>{formatTime(displayPosition)}</Text>
                        <View style={[styles.bitrateBadge, { backgroundColor: theme.surface }]}>
                            <Text style={[styles.bitrateText, { color: theme.textSecondary }]}>{bitrate} KBPS</Text>
                        </View>
                        <Text style={[styles.time, { color: theme.textSecondary }]}>
                            -{formatTime(Math.max(0, duration - displayPosition))}
                        </Text>
                    </View>
                </View>

                <View style={styles.controls}>
                    <Pressable style={styles.sideControl} onPress={skipToPrevious} hitSlop={8}>
                        <SkipBack size={34} color={theme.textPrimary} fill={theme.textPrimary} />
                    </Pressable>
                    <Pressable
                        style={styles.playControl}
                        onPress={() => {
                            tapHaptic();
                            void togglePlayPause();
                        }}
                        hitSlop={8}
                    >
                        {isPlaying ? (
                            <Pause size={46} color={theme.textPrimary} fill={theme.textPrimary} />
                        ) : (
                            <Play size={46} color={theme.textPrimary} fill={theme.textPrimary} />
                        )}
                    </Pressable>
                    <Pressable style={styles.sideControl} onPress={skipToNext} hitSlop={8}>
                        <SkipForward size={34} color={theme.textPrimary} fill={theme.textPrimary} />
                    </Pressable>
                </View>

                <View style={styles.toolbar}>
                    <Pressable
                        style={[
                            styles.toolButton,
                            { backgroundColor: panel === 'lyrics' ? APPLE_RED : 'transparent' },
                        ]}
                        onPress={() => toggle('lyrics')}
                        hitSlop={6}
                        accessibilityLabel="Lyrics"
                    >
                        <Quote size={22} color={panel === 'lyrics' ? '#FFFFFF' : theme.textSecondary} />
                    </Pressable>
                    <Pressable
                        style={[styles.toolButton, { backgroundColor: activeOption ? APPLE_RED : 'transparent' }]}
                        onPress={() => setTimerVisible(true)}
                        hitSlop={6}
                        accessibilityLabel="Sleep timer"
                    >
                        <Moon size={22} color={activeOption ? '#FFFFFF' : theme.textSecondary} />
                    </Pressable>
                    <Pressable
                        style={[styles.toolButton, { backgroundColor: panel === 'queue' ? APPLE_RED : 'transparent' }]}
                        onPress={() => {
                            tapHaptic();
                            toggle('queue');
                        }}
                        hitSlop={6}
                        accessibilityLabel="Up next"
                    >
                        <ListMusic size={22} color={panel === 'queue' ? '#FFFFFF' : theme.textSecondary} />
                    </Pressable>
                </View>
            </View>

            {sheet}
            <SleepTimerModal
                visible={timerVisible}
                activeOption={activeOption}
                onSelect={setSleepTimer}
                onClose={() => setTimerVisible(false)}
            />
        </View>
    );
};

const PlayerSheet: React.FC<PlayerSheetProps> = ({ onArtistPress }) => {
    const theme = useTheme();
    const expanded = usePlayerStore((s) => s.playerExpanded);
    const { height } = useWindowDimensions();
    const translateY = useRef(new Animated.Value(height)).current;
    const [mounted, setMounted] = useState(false);
    // Apple Music-style depth: the sheet shrinks a touch as it is dragged away (native-driven, no JS per frame).
    const depthScale = translateY.interpolate({
        inputRange: [0, height * 0.6],
        outputRange: [1, 0.94],
        extrapolate: 'clamp',
    });

    useEffect(() => {
        if (expanded) {
            setMounted(true);
            Animated.timing(translateY, {
                toValue: 0,
                duration: 280,
                easing: Easing.out(Easing.cubic),
                useNativeDriver: true,
            }).start();
        } else {
            Animated.timing(translateY, {
                toValue: height,
                duration: 230,
                easing: Easing.out(Easing.cubic),
                useNativeDriver: true,
            }).start(({ finished }) => {
                if (finished) setMounted(false);
            });
        }
    }, [expanded, height, translateY]);

    useEffect(() => {
        if (!expanded) return;
        const sub = BackHandler.addEventListener('hardwareBackPress', () => {
            closePlayer();
            return true;
        });
        return () => sub.remove();
    }, [expanded]);

    if (!mounted) return null;

    return (
        <Animated.View
            style={[
                StyleSheet.absoluteFill,
                { transform: [{ translateY }, { scale: depthScale }], backgroundColor: theme.background },
            ]}
        >
            <PlayerContent translateY={translateY} onArtistPress={onArtistPress} />
        </Animated.View>
    );
};

const styles = StyleSheet.create({
    root: { flex: 1 },
    flex: { flex: 1 },
    grabberRow: { height: 28, alignItems: 'center', justifyContent: 'center' },
    grabber: { width: 36, height: 5, borderRadius: 3, backgroundColor: GRABBER_COLOR },
    lyricsTopBar: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        paddingHorizontal: 24,
        paddingBottom: 8,
    },
    lyricsArt: { width: 48, height: 48, borderRadius: 6 },
    lyricsTitle: { fontSize: 16, fontWeight: '700' },
    lyricsArtist: { fontSize: 14, marginTop: 1 },
    panel: { flex: 1, marginHorizontal: 20 },
    panelLyrics: { marginHorizontal: 0 },
    artWrap: { flex: 1, alignItems: 'center', justifyContent: 'center' },
    artShadow: {
        borderRadius: 12,
        elevation: 14,
        shadowColor: '#000',
        shadowOpacity: 0.28,
        shadowRadius: 18,
        shadowOffset: { width: 0, height: 10 },
    },
    art: { borderRadius: 12 },
    artPlaceholder: { alignItems: 'center', justifyContent: 'center' },
    queueHeader: { fontSize: 22, fontWeight: '800', marginVertical: 12, marginLeft: 4 },
    queueRow: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 6,
        gap: 12,
        borderBottomWidth: StyleSheet.hairlineWidth,
    },
    queueArt: { width: 48, height: 48, borderRadius: 6 },
    queueTitle: { fontSize: 16, fontWeight: '500' },
    queueArtist: { fontSize: 14, marginTop: 1 },
    queueMore: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center' },
    queuePills: { flexDirection: 'row', gap: 10, marginTop: 8, marginLeft: 4 },
    queuePill: {
        width: 56,
        height: 38,
        borderRadius: 19,
        alignItems: 'center',
        justifyContent: 'center',
    },
    metaRow: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 32,
        marginTop: 28,
        gap: 10,
    },
    title: { fontSize: 20, fontWeight: '700' },
    artistPress: { alignSelf: 'flex-start', marginTop: 2 },
    artist: { fontSize: 18, fontWeight: '400' },
    circleButton: {
        width: 32,
        height: 32,
        borderRadius: 16,
        alignItems: 'center',
        justifyContent: 'center',
    },
    progressWrap: { paddingHorizontal: 32, marginTop: 18 },
    progressHit: { height: 28, justifyContent: 'center' },
    progressTrack: { overflow: 'hidden' },
    progressFill: { height: '100%' },
    timeRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 2 },
    time: { fontSize: 11, fontWeight: '600', fontVariant: ['tabular-nums'] },
    bitrateBadge: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 6 },
    bitrateText: { fontSize: 10, fontWeight: '800', letterSpacing: 0.6, textTransform: 'uppercase' },
    controls: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 48,
        marginTop: 14,
    },
    sideControl: { width: 52, height: 52, alignItems: 'center', justifyContent: 'center' },
    playControl: { width: 64, height: 64, alignItems: 'center', justifyContent: 'center' },
    toolbar: {
        flexDirection: 'row',
        justifyContent: 'space-around',
        alignItems: 'center',
        paddingHorizontal: 32,
        marginTop: 12,
    },
    toolButton: {
        width: 56,
        height: 38,
        borderRadius: 19,
        alignItems: 'center',
        justifyContent: 'center',
    },
});

export default PlayerSheet;
