import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
    Animated,
    BackHandler,
    Easing,
    FlatList,
    Image,
    PanResponder,
    Platform,
    Pressable,
    StyleSheet,
    Text,
    View,
    useWindowDimensions,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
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
import SyncedLyricsView from '../lyrics/SyncedLyricsView';
import SleepTimerModal from './SleepTimerModal';
import { COLORS } from '../../config/theme';
import { getStoredLocalPath } from '../../db/queries/tracks';
import { isFavorite, toggleFavorite } from '../../db/queries/playlists';
import { useAudioPlayer, usePlaybackProgress } from '../../hooks/useAudioPlayer';
import { useSleepTimer } from '../../hooks/useSleepTimer';
import { useSyncedLyrics } from '../../hooks/useSyncedLyrics';
import { useTheme } from '../../hooks/useTheme';
import { setPlaybackRate } from '../../services/AudioPlayerService';
import { downloadTrackOffline } from '../../services/DownloadService';
import { usePlayerStore } from '../../store/playerStore';
import { formatTime, resizeArtwork } from '../../utils/text';

type Panel = 'art' | 'lyrics' | 'queue';

const SPEEDS = [0.75, 1.0, 1.25, 1.5, 2.0];

const closePlayer = () => usePlayerStore.getState().setPlayerExpanded(false);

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
    const { position, duration } = usePlaybackProgress(500);
    const { activeOption, setSleepTimer } = useSleepTimer();

    const [panel, setPanel] = useState<Panel>('art');
    const [favorited, setFavorited] = useState(false);
    const [saved, setSaved] = useState(false);
    const [downloading, setDownloading] = useState(false);
    const [speed, setSpeed] = useState(1.0);
    const [timerVisible, setTimerVisible] = useState(false);
    const [barWidth, setBarWidth] = useState(1);

    const artScale = useRef(new Animated.Value(isPlaying ? 1 : 0.86)).current;
    useEffect(() => {
        Animated.spring(artScale, {
            toValue: isPlaying ? 1 : 0.86,
            friction: 7,
            tension: 60,
            useNativeDriver: true,
        }).start();
    }, [isPlaying, artScale]);

    const { syncedLines, plainLyrics, activeLineIndex, loading } = useSyncedLyrics(
        panel === 'lyrics' ? currentTrack : null,
        position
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

    // Drag the header down to dismiss.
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

    const artSize = Math.min(width - 56, 380);
    const ratio = duration > 0 ? Math.min(1, position / duration) : 0;
    const bgArt = resizeArtwork(currentTrack?.artworkUrl, 150);
    const toggle = (p: Panel) => setPanel((prev) => (prev === p ? 'art' : p));

    return (
        <View style={styles.root}>
            {/* Ambient colour bleed: a tiny blurred copy of the cover, faded into black. */}
            {bgArt ? (
                <Image
                    source={{ uri: bgArt }}
                    style={StyleSheet.absoluteFill}
                    blurRadius={Platform.OS === 'android' ? 30 : 70}
                    resizeMode="cover"
                />
            ) : null}
            <LinearGradient
                colors={['rgba(0,0,0,0.20)', 'rgba(0,0,0,0.72)', '#000000']}
                locations={[0, 0.55, 1]}
                style={StyleSheet.absoluteFill}
            />

            <View style={{ flex: 1, paddingTop: insets.top, paddingBottom: Math.max(insets.bottom, 16) }}>
                <View style={styles.header} {...dragResponder.panHandlers}>
                    <Pressable onPress={closePlayer} style={styles.headerButton} hitSlop={8}>
                        <ChevronDown size={30} color={COLORS.textPrimary} />
                    </Pressable>
                    <View style={styles.grabber} />
                    <View style={styles.headerButton} />
                </View>

                <View style={styles.panel}>
                    {panel === 'art' && (
                        <View style={styles.artWrap}>
                            <Animated.View
                                style={[styles.artShadow, { width: artSize, height: artSize, transform: [{ scale: artScale }] }]}
                            >
                                {currentTrack?.artworkUrl ? (
                                    <Image
                                        source={{ uri: currentTrack.artworkUrl }}
                                        style={[styles.art, { width: artSize, height: artSize }]}
                                    />
                                ) : (
                                    <View style={[styles.art, styles.artPlaceholder, { width: artSize, height: artSize }]}>
                                        <Music size={72} color={COLORS.textSecondary} />
                                    </View>
                                )}
                            </Animated.View>
                        </View>
                    )}
                    {panel === 'lyrics' && (
                        <SyncedLyricsView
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
                            ListHeaderComponent={<Text style={styles.queueHeader}>Up Next</Text>}
                            initialScrollIndex={undefined}
                            renderItem={({ item, index }) => (
                                <Pressable style={styles.queueRow} onPress={() => skipToQueueIndex(index)}>
                                    {item.artworkUrl ? (
                                        <Image source={{ uri: item.artworkUrl }} style={styles.queueArt} />
                                    ) : (
                                        <View style={[styles.queueArt, styles.artPlaceholder]} />
                                    )}
                                    <View style={{ flex: 1 }}>
                                        <Text
                                            style={[styles.queueTitle, index === queueIndex && { color: theme.accent }]}
                                            numberOfLines={1}
                                        >
                                            {item.title}
                                        </Text>
                                        <Text style={styles.queueArtist} numberOfLines={1}>
                                            {item.artist}
                                        </Text>
                                    </View>
                                </Pressable>
                            )}
                        />
                    )}
                </View>

                <View style={styles.metaRow}>
                    <View style={{ flex: 1 }}>
                        <Text style={styles.title} numberOfLines={1}>
                            {currentTrack?.title ?? 'Not Playing'}
                        </Text>
                        <Text style={styles.artist} numberOfLines={1}>
                            {currentTrack?.artist ?? ''}
                        </Text>
                    </View>
                    <Pressable onPress={handleFavorite} style={styles.heartButton} hitSlop={8}>
                        <Heart
                            size={26}
                            color={favorited ? theme.accent : COLORS.textPrimary}
                            fill={favorited ? theme.accent : 'transparent'}
                        />
                    </Pressable>
                </View>

                <View style={styles.progressWrap}>
                    <Pressable
                        style={styles.progressHit}
                        onLayout={(e) => setBarWidth(Math.max(1, e.nativeEvent.layout.width))}
                        onPress={(e) => duration > 0 && seekTo((e.nativeEvent.locationX / barWidth) * duration)}
                    >
                        <View style={styles.progressTrack} pointerEvents="none">
                            <View style={[styles.progressFill, { width: `${ratio * 100}%` }]} />
                        </View>
                    </Pressable>
                    <View style={styles.timeRow}>
                        <Text style={styles.time}>{formatTime(position)}</Text>
                        <Text style={styles.time}>-{formatTime(Math.max(0, duration - position))}</Text>
                    </View>
                </View>

                <View style={styles.controls}>
                    <Pressable style={styles.sideControl} onPress={shuffleUpNext} hitSlop={8}>
                        <Shuffle size={22} color={COLORS.textPrimary} />
                    </Pressable>
                    <Pressable style={styles.sideControl} onPress={skipToPrevious} hitSlop={8}>
                        <SkipBack size={34} color={COLORS.textPrimary} fill={COLORS.textPrimary} />
                    </Pressable>
                    <Pressable style={styles.playButton} onPress={togglePlayPause}>
                        {isPlaying ? (
                            <Pause size={34} color="#000" fill="#000" />
                        ) : (
                            <Play size={34} color="#000" fill="#000" />
                        )}
                    </Pressable>
                    <Pressable style={styles.sideControl} onPress={skipToNext} hitSlop={8}>
                        <SkipForward size={34} color={COLORS.textPrimary} fill={COLORS.textPrimary} />
                    </Pressable>
                    <Pressable style={styles.sideControl} onPress={cycleRepeatMode} hitSlop={8}>
                        {repeatMode === 'track' ? (
                            <Repeat1 size={22} color={theme.accent} />
                        ) : (
                            <Repeat size={22} color={repeatMode === 'queue' ? theme.accent : COLORS.textPrimary} />
                        )}
                    </Pressable>
                </View>

                <View style={styles.toolbar}>
                    <Pressable style={styles.toolButton} onPress={() => toggle('lyrics')} hitSlop={6}>
                        <FileText size={22} color={panel === 'lyrics' ? theme.accent : COLORS.textSecondary} />
                    </Pressable>
                    <Pressable style={styles.toolButton} onPress={() => toggle('queue')} hitSlop={6}>
                        <ListMusic size={22} color={panel === 'queue' ? theme.accent : COLORS.textSecondary} />
                    </Pressable>
                    <Pressable style={styles.toolButton} onPress={() => setTimerVisible(true)} hitSlop={6}>
                        <Moon size={22} color={activeOption ? theme.accent : COLORS.textSecondary} />
                    </Pressable>
                    <Pressable style={styles.toolButton} onPress={handleSpeed} hitSlop={6}>
                        <Text style={[styles.speedText, speed !== 1 && { color: theme.accent }]}>{speed}x</Text>
                    </Pressable>
                    <Pressable style={styles.toolButton} onPress={handleSave} hitSlop={6}>
                        <Download
                            size={22}
                            color={saved ? theme.accent : downloading ? COLORS.textPrimary : COLORS.textSecondary}
                        />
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

/**
 * Full-screen player rendered as an in-tree overlay (not a native modal route), so it can never
 * leave an invisible touch-blocking screen behind. Nothing is mounted while it is closed.
 */
const PlayerSheet: React.FC = () => {
    const expanded = usePlayerStore((s) => s.playerExpanded);
    const { height } = useWindowDimensions();
    const translateY = useRef(new Animated.Value(height)).current;
    const [mounted, setMounted] = useState(false);

    useEffect(() => {
        if (expanded) {
            setMounted(true);
            Animated.timing(translateY, {
                toValue: 0,
                duration: 300,
                easing: Easing.out(Easing.cubic),
                useNativeDriver: true,
            }).start();
        } else {
            Animated.timing(translateY, {
                toValue: height,
                duration: 240,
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
            style={[StyleSheet.absoluteFill, { transform: [{ translateY }], backgroundColor: '#000' }]}
        >
            <PlayerContent translateY={translateY} />
        </Animated.View>
    );
};

const styles = StyleSheet.create({
    root: { flex: 1, backgroundColor: '#000' },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 12,
        height: 52,
    },
    headerButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
    grabber: { width: 40, height: 5, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.35)' },
    panel: { flex: 1, marginHorizontal: 12 },
    artWrap: { flex: 1, alignItems: 'center', justifyContent: 'center' },
    artShadow: {
        borderRadius: 22,
        backgroundColor: '#111',
        elevation: 24,
        shadowColor: '#000',
        shadowOpacity: 0.5,
        shadowRadius: 24,
        shadowOffset: { width: 0, height: 12 },
    },
    art: { borderRadius: 22, backgroundColor: COLORS.surface },
    artPlaceholder: { alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.surface },
    queueHeader: { color: COLORS.textPrimary, fontSize: 22, fontWeight: '800', marginVertical: 12, marginLeft: 4 },
    queueRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8, gap: 12 },
    queueArt: { width: 48, height: 48, borderRadius: 6, backgroundColor: COLORS.surface },
    queueTitle: { color: COLORS.textPrimary, fontSize: 16, fontWeight: '600' },
    queueArtist: { color: COLORS.textSecondary, fontSize: 14, marginTop: 1 },
    metaRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 28, marginTop: 8 },
    title: { color: COLORS.textPrimary, fontSize: 24, fontWeight: '800' },
    artist: { color: 'rgba(255,255,255,0.65)', fontSize: 18, marginTop: 2 },
    heartButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
    progressWrap: { paddingHorizontal: 28, marginTop: 14 },
    progressHit: { height: 26, justifyContent: 'center' },
    progressTrack: { height: 5, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.25)', overflow: 'hidden' },
    progressFill: { height: '100%', backgroundColor: '#FFFFFF' },
    timeRow: { flexDirection: 'row', justifyContent: 'space-between' },
    time: { color: 'rgba(255,255,255,0.55)', fontSize: 12, fontWeight: '500' },
    controls: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 24,
        marginTop: 10,
    },
    sideControl: { width: 52, height: 52, alignItems: 'center', justifyContent: 'center' },
    playButton: {
        width: 76,
        height: 76,
        borderRadius: 38,
        backgroundColor: '#FFFFFF',
        alignItems: 'center',
        justifyContent: 'center',
    },
    toolbar: {
        flexDirection: 'row',
        justifyContent: 'space-around',
        alignItems: 'center',
        paddingHorizontal: 20,
        marginTop: 14,
    },
    toolButton: { width: 48, height: 44, alignItems: 'center', justifyContent: 'center' },
    speedText: { color: COLORS.textSecondary, fontSize: 14, fontWeight: '700' },
});

export default PlayerSheet;
