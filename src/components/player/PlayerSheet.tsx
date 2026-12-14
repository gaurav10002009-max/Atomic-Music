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
    ChevronDown,
    FileText,
    Infinity as InfinityIcon,
    ListMusic,
    MoreHorizontal,
    Moon,
    Music,
    Pause,
    Play,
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

const closePlayer = () => usePlayerStore.getState().setPlayerExpanded(false);

const clamp = (val: number, min: number, max: number) => Math.max(min, Math.min(max, val));

const springBack = (value: Animated.Value) =>
    Animated.spring(value, { toValue: 0, stiffness: 260, damping: 26, mass: 1, useNativeDriver: true }).start();

const PlayerContent: React.FC<{ translateY: Animated.Value }> = ({ translateY }) => {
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

    // Local seek state so useProgress() never fights the user's finger while scrubbing
    const [isSeeking, setIsSeeking] = useState(false);
    const [dragPosition, setDragPosition] = useState(0);
    const barWidthRef = useRef(1);
    const durationRef = useRef(0);
    const grantPositionRef = useRef(0);
    const dragPositionRef = useRef(0);
    const seekClearTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    durationRef.current = duration;

    useEffect(() => {
        return () => {
            if (seekClearTimerRef.current) clearTimeout(seekClearTimerRef.current);
        };
    }, []);

    const artScale = useRef(new Animated.Value(isPlaying ? 1 : 0.88)).current;
    useEffect(() => {
        Animated.spring(artScale, {
            toValue: isPlaying ? 1 : 0.88,
            stiffness: 210,
            damping: 15,
            mass: 0.9,
            useNativeDriver: true,
        }).start();
    }, [isPlaying, artScale]);

    // Stable lyric-tap handler (the lyric rows are memoised): tap a line -> seek to its timestamp.
    const seekToRef = useRef(seekTo);
    seekToRef.current = seekTo;
    const handleSeekToMs = useCallback((ms: number) => {
        void seekToRef.current(ms / 1000);
    }, []);

    const displayPosition = isSeeking ? dragPosition : position;
    const { syncedLines, plainLyrics, activeLineIndex, loading } = useSyncedLyrics(
        panel === 'lyrics' ? currentTrack : null,
        displayPosition
    );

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

    const seekResponder = useMemo(
        () =>
            PanResponder.create({
                onStartShouldSetPanResponder: () => durationRef.current > 0,
                onMoveShouldSetPanResponder: () => durationRef.current > 0,
                onPanResponderTerminationRequest: () => false,
                onPanResponderGrant: (evt) => {
                    if (seekClearTimerRef.current) {
                        clearTimeout(seekClearTimerRef.current);
                        seekClearTimerRef.current = null;
                    }
                    const d = durationRef.current;
                    if (d <= 0) return;
                    const ratio = clamp(evt.nativeEvent.locationX / barWidthRef.current, 0, 1);
                    const target = ratio * d;
                    grantPositionRef.current = target;
                    dragPositionRef.current = target;
                    setIsSeeking(true);
                    setDragPosition(target);
                },
                onPanResponderMove: (_evt, g) => {
                    const d = durationRef.current;
                    if (d <= 0) return;
                    const deltaSec = (g.dx / barWidthRef.current) * d;
                    const target = clamp(grantPositionRef.current + deltaSec, 0, d);
                    dragPositionRef.current = target;
                    setDragPosition(target);
                },
                onPanResponderRelease: () => {
                    const finalPos = dragPositionRef.current;
                    void seekTo(finalPos);
                    seekClearTimerRef.current = setTimeout(() => {
                        setIsSeeking(false);
                    }, 180);
                },
                onPanResponderTerminate: () => {
                    setIsSeeking(false);
                },
            }),
        [seekTo]
    );

    const handleFavorite = async () => {
        if (!currentTrack) return;
        tapHaptic();
        setFavorited(await toggleFavorite(currentTrack));
    };

    const artSize = Math.min(width - 56, 360);
    const ratio = duration > 0 ? clamp(displayPosition / duration, 0, 1) : 0;
    const toggle = (p: Panel) => setPanel((prev) => (prev === p ? 'art' : p));
    const playIconColor = theme.isDark ? '#000000' : '#FFFFFF';
    const playBgColor = theme.textPrimary;
    const lyricsMode = panel === 'lyrics';
    const bitrate = audioQuality === 'high' && currentTrack?.hasHighQuality !== false ? '320' : '160';

    return (
        <View style={[styles.root, { backgroundColor: theme.background }]}>
            <StatusBar barStyle={theme.statusBarStyle} />
            <View style={{ flex: 1, paddingTop: insets.top, paddingBottom: Math.max(insets.bottom, 16) }}>
                {lyricsMode ? (
                    <View>
                        <View style={styles.lyricsGrabberRow} {...dragResponder.panHandlers}>
                            <View style={[styles.grabber, { backgroundColor: theme.divider }]} />
                        </View>
                        <View style={styles.lyricsTopBar}>
                            <Pressable onPress={() => toggle('lyrics')} hitSlop={6}>
                                {currentTrack?.artworkUrl ? (
                                    <Image
                                        source={{ uri: currentTrack.artworkUrl }}
                                        style={[styles.lyricsArt, { backgroundColor: theme.surface }]}
                                    />
                                ) : (
                                    <View
                                        style={[styles.lyricsArt, styles.artPlaceholder, { backgroundColor: theme.surface }]}
                                    >
                                        <Music size={20} color={theme.textSecondary} />
                                    </View>
                                )}
                            </Pressable>
                            <View style={{ flex: 1 }}>
                                <Text style={[styles.lyricsTitle, { color: theme.textPrimary }]} numberOfLines={1}>
                                    {currentTrack?.title ?? 'Not Playing'}
                                </Text>
                                <Text style={[styles.lyricsArtist, { color: theme.textSecondary }]} numberOfLines={1}>
                                    {currentTrack?.artist ?? ''}
                                </Text>
                            </View>
                            <Pressable onPress={handleFavorite} style={styles.lyricsHeart} hitSlop={10}>
                                <Star
                                    size={26}
                                    color={favorited ? theme.accent : theme.textPrimary}
                                    fill={favorited ? theme.accent : 'transparent'}
                                />
                            </Pressable>
                        </View>
                    </View>
                ) : (
                <View style={styles.header} {...dragResponder.panHandlers}>
                    <Pressable onPress={closePlayer} style={styles.headerButton} hitSlop={8}>
                        <ChevronDown size={28} color={theme.textPrimary} />
                    </Pressable>
                    <View style={styles.headerCenter}>
                        <View style={[styles.grabber, { backgroundColor: theme.divider }]} />
                        {currentTrack?.album ? (
                            <Text style={[styles.albumHeader, { color: theme.textSecondary }]} numberOfLines={1}>
                                {currentTrack.album}
                            </Text>
                        ) : null}
                    </View>
                    <View style={styles.headerButton} />
                </View>
                )}

                <View style={[styles.panel, lyricsMode && styles.panelLyrics]}>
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
                                            style={[styles.queuePill, { backgroundColor: isShuffled ? theme.accent : theme.surface }]}
                                            onPress={() => {
                                                tapHaptic();
                                                void shuffleUpNext();
                                            }}
                                        >
                                            <Shuffle size={18} color={isShuffled ? '#FFFFFF' : theme.textPrimary} />
                                        </Pressable>
                                        <Pressable
                                            style={[styles.queuePill, { backgroundColor: repeatMode !== 'off' ? theme.accent : theme.surface }]}
                                            onPress={() => {
                                                tapHaptic();
                                                void cycleRepeatMode();
                                            }}
                                        >
                                            {repeatMode === 'track' ? (
                                                <Repeat1 size={18} color="#FFFFFF" />
                                            ) : (
                                                <Repeat size={18} color={repeatMode === 'queue' ? '#FFFFFF' : theme.textPrimary} />
                                            )}
                                        </Pressable>
                                        <Pressable
                                            style={[styles.queuePill, { backgroundColor: autoplay ? theme.accent : theme.surface }]}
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
                                        <View
                                            style={[styles.queueArt, styles.artPlaceholder, { backgroundColor: theme.surface }]}
                                        >
                                            <Music size={18} color={theme.textSecondary} />
                                        </View>
                                    )}
                                    <View style={{ flex: 1 }}>
                                        <Text
                                            style={[
                                                styles.queueTitle,
                                                { color: index === queueIndex ? theme.accent : theme.textPrimary },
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
                        <View style={{ flex: 1 }}>
                            <Text style={[styles.title, { color: theme.textPrimary }]} numberOfLines={1}>
                                {currentTrack?.title ?? 'Not Playing'}
                            </Text>
                            <Text style={[styles.artist, { color: theme.textSecondary }]} numberOfLines={1}>
                                {currentTrack?.artist ?? ''}
                            </Text>
                        </View>
                        <Pressable
                            onPress={handleFavorite}
                            style={[styles.heartButton, { backgroundColor: theme.surface }]}
                            hitSlop={8}
                        >
                            <Star
                                size={20}
                                color={favorited ? theme.accent : theme.textPrimary}
                                fill={favorited ? theme.accent : 'transparent'}
                            />
                        </Pressable>
                        <Pressable
                            onPress={() => currentTrack && openSheet(currentTrack)}
                            style={[styles.heartButton, { backgroundColor: theme.surface }]}
                            hitSlop={8}
                        >
                            <MoreHorizontal size={20} color={theme.textPrimary} />
                        </Pressable>
                    </View>
                )}

                <View style={[styles.progressWrap, lyricsMode && styles.progressWrapLyrics]}>
                    <View
                        style={styles.progressHit}
                        onLayout={(e) => {
                            barWidthRef.current = Math.max(1, e.nativeEvent.layout.width);
                        }}
                        {...seekResponder.panHandlers}
                    >
                        <View
                            style={[
                                styles.progressTrack,
                                {
                                    height: isSeeking ? 6 : 4,
                                    backgroundColor: theme.surfaceElevated,
                                },
                            ]}
                            pointerEvents="none"
                        >
                            <View
                                style={[
                                    styles.progressFill,
                                    {
                                        width: `${ratio * 100}%`,
                                        backgroundColor: isSeeking ? theme.accent : theme.textPrimary,
                                    },
                                ]}
                            />
                        </View>
                        <View
                            pointerEvents="none"
                            style={[
                                styles.seekThumb,
                                {
                                    left: `${ratio * 100}%`,
                                    width: isSeeking ? 14 : 10,
                                    height: isSeeking ? 14 : 10,
                                    borderRadius: isSeeking ? 7 : 5,
                                    marginLeft: isSeeking ? -7 : -5,
                                    backgroundColor: isSeeking ? theme.accent : theme.textPrimary,
                                },
                            ]}
                        />
                    </View>
                    <View style={styles.timeRow}>
                        <Text style={[styles.time, { color: theme.textSecondary }]}>
                            {formatTime(displayPosition)}
                        </Text>
                        <View style={[styles.bitrateBadge, { backgroundColor: theme.surface }]}>
                            <Text style={[styles.bitrateText, { color: theme.textSecondary }]}>{bitrate} KBPS</Text>
                        </View>
                        <Text style={[styles.time, { color: theme.textSecondary }]}>
                            -{formatTime(Math.max(0, duration - displayPosition))}
                        </Text>
                    </View>
                </View>

                <View style={styles.lyricsControls}>
                    <Pressable style={styles.sideControl} onPress={skipToPrevious} hitSlop={8}>
                        <SkipBack size={34} color={theme.textPrimary} fill={theme.textPrimary} />
                    </Pressable>
                    <Pressable
                        style={[styles.playButton, { backgroundColor: playBgColor }]}
                        onPress={() => {
                            tapHaptic();
                            void togglePlayPause();
                        }}
                    >
                        {isPlaying ? (
                            <Pause size={32} color={playIconColor} fill={playIconColor} />
                        ) : (
                            <Play size={32} color={playIconColor} fill={playIconColor} />
                        )}
                    </Pressable>
                    <Pressable style={styles.sideControl} onPress={skipToNext} hitSlop={8}>
                        <SkipForward size={34} color={theme.textPrimary} fill={theme.textPrimary} />
                    </Pressable>
                </View>

                <View style={styles.toolbar}>
                    <Pressable
                        style={[styles.toolButton, panel === 'lyrics' && { backgroundColor: theme.accentSoft }]}
                        onPress={() => toggle('lyrics')}
                        hitSlop={6}
                        accessibilityLabel="Lyrics"
                    >
                        <FileText size={22} color={panel === 'lyrics' ? theme.accent : theme.textSecondary} />
                    </Pressable>
                    <Pressable
                        style={[styles.toolButton, activeOption && { backgroundColor: theme.accentSoft }]}
                        onPress={() => setTimerVisible(true)}
                        hitSlop={6}
                        accessibilityLabel="Sleep timer"
                    >
                        <Moon size={22} color={activeOption ? theme.accent : theme.textSecondary} />
                    </Pressable>
                    <Pressable
                        style={[styles.toolButton, panel === 'queue' && { backgroundColor: theme.accentSoft }]}
                        onPress={() => {
                            tapHaptic();
                            toggle('queue');
                        }}
                        hitSlop={6}
                        accessibilityLabel="Up next"
                    >
                        <ListMusic size={22} color={panel === 'queue' ? theme.accent : theme.textSecondary} />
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

const PlayerSheet: React.FC = () => {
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
            <PlayerContent translateY={translateY} />
        </Animated.View>
    );
};

const styles = StyleSheet.create({
    root: { flex: 1 },
    panelLyrics: { marginHorizontal: 0, paddingHorizontal: 24 },
    lyricsGrabberRow: { height: 28, alignItems: 'center', justifyContent: 'center' },
    lyricsTopBar: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        paddingHorizontal: 24,
        paddingBottom: 8,
    },
    lyricsArt: { width: 48, height: 48, borderRadius: 8 },
    lyricsTitle: { fontSize: 17, fontWeight: '800' },
    lyricsArtist: { fontSize: 14, marginTop: 1 },
    lyricsHeart: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
    progressWrapLyrics: { marginTop: 6 },
    lyricsControls: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 36,
        marginTop: 8,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 12,
        height: 54,
    },
    headerButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
    headerCenter: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 5 },
    grabber: { width: 38, height: 5, borderRadius: 3 },
    albumHeader: { fontSize: 12, fontWeight: '600' },
    panel: { flex: 1, marginHorizontal: 12 },
    artWrap: { flex: 1, alignItems: 'center', justifyContent: 'center' },
    artShadow: {
        borderRadius: 16,
        elevation: 14,
        shadowColor: '#000',
        shadowOpacity: 0.28,
        shadowRadius: 18,
        shadowOffset: { width: 0, height: 10 },
    },
    art: { borderRadius: 16 },
    artPlaceholder: { alignItems: 'center', justifyContent: 'center' },
    queueHeader: { fontSize: 22, fontWeight: '800', marginVertical: 12, marginLeft: 4 },
    queueRow: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 10,
        gap: 12,
        borderBottomWidth: StyleSheet.hairlineWidth,
    },
    queueArt: { width: 48, height: 48, borderRadius: 6 },
    queueTitle: { fontSize: 16, fontWeight: '600' },
    queueArtist: { fontSize: 14, marginTop: 1 },
    metaRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 28, marginTop: 8, gap: 10 },
    title: { fontSize: 23, fontWeight: '800', letterSpacing: -0.3 },
    artist: { fontSize: 17, marginTop: 2 },
    heartButton: {
        width: 38,
        height: 38,
        borderRadius: 19,
        alignItems: 'center',
        justifyContent: 'center',
    },
    progressWrap: { paddingHorizontal: 28, marginTop: 14 },
    progressHit: { height: 28, justifyContent: 'center' },
    progressTrack: { borderRadius: 3, overflow: 'hidden' },
    progressFill: { height: '100%' },
    seekThumb: { position: 'absolute', top: '50%', transform: [{ translateY: -5 }] },
    timeRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 2 },
    time: { fontSize: 12, fontWeight: '600', fontVariant: ['tabular-nums'] },
    controls: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 24,
        marginTop: 12,
    },
    modeButton: {
        width: 42,
        height: 36,
        borderRadius: 10,
        alignItems: 'center',
        justifyContent: 'center',
    },
    sideControl: { width: 52, height: 52, alignItems: 'center', justifyContent: 'center' },
    playButton: {
        width: 72,
        height: 72,
        borderRadius: 36,
        alignItems: 'center',
        justifyContent: 'center',
    },
    toolbar: {
        flexDirection: 'row',
        justifyContent: 'space-around',
        alignItems: 'center',
        paddingHorizontal: 20,
        marginTop: 16,
    },
    toolButton: {
        width: 56,
        height: 38,
        borderRadius: 10,
        alignItems: 'center',
        justifyContent: 'center',
    },
    queuePills: { flexDirection: 'row', gap: 10, marginTop: 8, marginLeft: 4 },
    queuePill: {
        width: 56,
        height: 38,
        borderRadius: 19,
        alignItems: 'center',
        justifyContent: 'center',
    },
    queueMore: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center' },
    bitrateBadge: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 5 },
    bitrateText: { fontSize: 10, fontWeight: '800', letterSpacing: 0.6 },
});

export default PlayerSheet;
