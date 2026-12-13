import React, { useEffect, useMemo, useRef, useState } from 'react';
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
    CheckCircle2,
    ChevronDown,
    Download,
    FileText,
    Heart,
    ListMusic,
    Moon,
    Music,
    Pause,
    Play,
    Repeat,
    Repeat1,
    Shuffle,
    SkipBack,
    SkipForward,
} from 'lucide-react-native';
import LeftAlignedLyricsView from '../lyrics/LeftAlignedLyricsView';
import SleepTimerModal from './SleepTimerModal';
import { getStoredLocalPath } from '../../db/queries/tracks';
import { isFavorite, toggleFavorite } from '../../db/queries/playlists';
import { useAudioPlayer, usePlaybackProgress } from '../../hooks/useAudioPlayer';
import { useSleepTimer } from '../../hooks/useSleepTimer';
import { useSyncedLyrics } from '../../hooks/useSyncedLyrics';
import { useTheme } from '../../hooks/useTheme';
import { setPlaybackRate } from '../../services/AudioPlayerService';
import { downloadTrackOffline } from '../../services/DownloadService';
import { usePlayerStore } from '../../store/playerStore';
import { formatTime } from '../../utils/text';

type Panel = 'art' | 'lyrics' | 'queue';

const SPEEDS = [0.75, 1.0, 1.25, 1.5, 2.0];

const closePlayer = () => usePlayerStore.getState().setPlayerExpanded(false);

const clamp = (val: number, min: number, max: number) => Math.max(min, Math.min(max, val));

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
    const [saved, setSaved] = useState(false);
    const [downloading, setDownloading] = useState(false);
    const [speed, setSpeed] = useState(1.0);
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
            friction: 7,
            tension: 65,
            useNativeDriver: true,
        }).start();
    }, [isPlaying, artScale]);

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
            setSaved(false);
            return;
        }
        isFavorite(trackId).then((res) => active && setFavorited(res)).catch(() => undefined);
        getStoredLocalPath(trackId).then((p) => active && setSaved(p !== null));
        return () => {
            active = false;
        };
    }, [trackId]);

    const dragResponder = useMemo(
        () =>
            PanResponder.create({
                onMoveShouldSetPanResponder: (_e, g) => g.dy > 8 && Math.abs(g.dy) > Math.abs(g.dx),
                onPanResponderMove: (_e, g) => {
                    if (g.dy > 0) translateY.setValue(g.dy);
                },
                onPanResponderRelease: (_e, g) => {
                    if (g.dy > 120 || g.vy > 1) closePlayer();
                    else Animated.spring(translateY, { toValue: 0, useNativeDriver: true }).start();
                },
                onPanResponderTerminate: () => {
                    Animated.spring(translateY, { toValue: 0, useNativeDriver: true }).start();
                },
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
        setFavorited(await toggleFavorite(currentTrack));
    };

    const handleSave = async () => {
        if (!currentTrack || downloading || saved) return;
        setDownloading(true);
        try {
            await downloadTrackOffline(currentTrack);
            setSaved(true);
        } catch (error) {
            console.warn('Download failed:', error);
        } finally {
            setDownloading(false);
        }
    };

    const handleSpeed = async () => {
        const next = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length];
        setSpeed(next);
        await setPlaybackRate(next);
    };

    const artSize = Math.min(width - 56, 360);
    const ratio = duration > 0 ? clamp(displayPosition / duration, 0, 1) : 0;
    const toggle = (p: Panel) => setPanel((prev) => (prev === p ? 'art' : p));
    const playIconColor = theme.isDark ? '#000000' : '#FFFFFF';
    const playBgColor = theme.textPrimary;
    const lyricsMode = panel === 'lyrics';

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
                                <Heart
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
                        <View style={styles.artWrap}>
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
                            onSeekToMs={(ms) => seekTo(ms / 1000)}
                        />
                    )}
                    {panel === 'queue' && (
                        <FlatList
                            data={queue}
                            keyExtractor={(item, i) => `${item.id}-${i}`}
                            showsVerticalScrollIndicator={false}
                            ListHeaderComponent={
                                <Text style={[styles.queueHeader, { color: theme.textPrimary }]}>Playing Next</Text>
                            }
                            renderItem={({ item, index }) => (
                                <Pressable
                                    style={[styles.queueRow, { borderBottomColor: theme.divider }]}
                                    onPress={() => skipToQueueIndex(index)}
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
                            <Heart
                                size={20}
                                color={favorited ? theme.accent : theme.textPrimary}
                                fill={favorited ? theme.accent : 'transparent'}
                            />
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
                        <Text style={[styles.time, { color: theme.textSecondary }]}>
                            -{formatTime(Math.max(0, duration - displayPosition))}
                        </Text>
                    </View>
                </View>

                {lyricsMode ? (
                    <View style={styles.lyricsControls}>
                        <Pressable style={styles.sideControl} onPress={skipToPrevious} hitSlop={8}>
                            <SkipBack size={34} color={theme.textPrimary} fill={theme.textPrimary} />
                        </Pressable>
                        <Pressable
                            style={[styles.playButton, { backgroundColor: playBgColor }]}
                            onPress={togglePlayPause}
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
                ) : (
                    <View style={styles.controls}>
                        <Pressable
                            style={[
                                styles.modeButton,
                                isShuffled && { backgroundColor: theme.accentSoft },
                            ]}
                            onPress={shuffleUpNext}
                            hitSlop={8}
                        >
                            <Shuffle size={20} color={isShuffled ? theme.accent : theme.textSecondary} />
                        </Pressable>
                        <Pressable style={styles.sideControl} onPress={skipToPrevious} hitSlop={8}>
                            <SkipBack size={32} color={theme.textPrimary} fill={theme.textPrimary} />
                        </Pressable>
                        <Pressable
                            style={[styles.playButton, { backgroundColor: playBgColor }]}
                            onPress={togglePlayPause}
                        >
                            {isPlaying ? (
                                <Pause size={32} color={playIconColor} fill={playIconColor} />
                            ) : (
                                <Play size={32} color={playIconColor} fill={playIconColor} />
                            )}
                        </Pressable>
                        <Pressable style={styles.sideControl} onPress={skipToNext} hitSlop={8}>
                            <SkipForward size={32} color={theme.textPrimary} fill={theme.textPrimary} />
                        </Pressable>
                        <Pressable
                            style={[
                                styles.modeButton,
                                repeatMode !== 'off' && { backgroundColor: theme.accentSoft },
                            ]}
                            onPress={cycleRepeatMode}
                            hitSlop={8}
                        >
                            {repeatMode === 'track' ? (
                                <Repeat1 size={20} color={theme.accent} />
                            ) : (
                                <Repeat
                                    size={20}
                                    color={repeatMode === 'queue' ? theme.accent : theme.textSecondary}
                                />
                            )}
                        </Pressable>
                    </View>
                )}

                <View style={styles.toolbar}>
                    <Pressable
                        style={[styles.toolButton, panel === 'lyrics' && { backgroundColor: theme.accentSoft }]}
                        onPress={() => toggle('lyrics')}
                        hitSlop={6}
                    >
                        <FileText size={20} color={panel === 'lyrics' ? theme.accent : theme.textSecondary} />
                    </Pressable>
                    <Pressable
                        style={[styles.toolButton, panel === 'queue' && { backgroundColor: theme.accentSoft }]}
                        onPress={() => toggle('queue')}
                        hitSlop={6}
                    >
                        <ListMusic size={20} color={panel === 'queue' ? theme.accent : theme.textSecondary} />
                    </Pressable>
                    <Pressable
                        style={[styles.toolButton, activeOption && { backgroundColor: theme.accentSoft }]}
                        onPress={() => setTimerVisible(true)}
                        hitSlop={6}
                    >
                        <Moon size={20} color={activeOption ? theme.accent : theme.textSecondary} />
                    </Pressable>
                    <Pressable
                        style={[styles.toolButton, speed !== 1 && { backgroundColor: theme.accentSoft }]}
                        onPress={handleSpeed}
                        hitSlop={6}
                    >
                        <Text style={[styles.speedText, { color: speed !== 1 ? theme.accent : theme.textSecondary }]}>
                            {speed}x
                        </Text>
                    </Pressable>
                    <Pressable
                        style={[styles.toolButton, saved && { backgroundColor: theme.accentSoft }]}
                        onPress={handleSave}
                        hitSlop={6}
                    >
                        {saved ? (
                            <CheckCircle2 size={20} color={theme.accent} />
                        ) : (
                            <Download
                                size={20}
                                color={downloading ? theme.textPrimary : theme.textSecondary}
                            />
                        )}
                    </Pressable>
                </View>
            </View>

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
                duration: 220,
                easing: Easing.in(Easing.cubic),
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
                { transform: [{ translateY }], backgroundColor: theme.background },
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
    metaRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 28, marginTop: 8, gap: 12 },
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
    timeRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 2 },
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
        width: 46,
        height: 38,
        borderRadius: 10,
        alignItems: 'center',
        justifyContent: 'center',
    },
    speedText: { fontSize: 13, fontWeight: '800' },
});

export default PlayerSheet;
