import React, { useEffect, useState } from 'react';
import { Image, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import {
    ChevronDown,
    Download,
    FileText,
    Heart,
    Moon,
    Music,
    Pause,
    Play,
    Repeat,
    Shuffle,
    SkipBack,
    SkipForward,
} from 'lucide-react-native';
import SyncedLyricsView from '../components/lyrics/SyncedLyricsView';
import SleepTimerModal from '../components/player/SleepTimerModal';
import { BORDER_RADIUS, COLORS, SPACING } from '../config/theme';
import { isFavorite, toggleFavorite } from '../db/queries/playlists';
import { useAudioPlayer } from '../hooks/useAudioPlayer';
import { useSleepTimer } from '../hooks/useSleepTimer';
import { useSyncedLyrics } from '../hooks/useSyncedLyrics';
import { setPlaybackRate } from '../services/AudioPlayerService';
import { downloadTrackOffline } from '../services/DownloadService';

const formatTime = (seconds: number): string => {
    if (!seconds || seconds < 0) return '0:00';
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
};

const NowPlayingScreen = () => {
    const navigation = useNavigation();
    const {
        currentTrack,
        isPlaying,
        shuffle,
        repeatMode,
        position,
        duration,
        togglePlayPause,
        skipToNext,
        skipToPrevious,
        seekTo,
        toggleShuffle,
        cycleRepeatMode,
    } = useAudioPlayer();

    const [showLyrics, setShowLyrics] = useState(false);
    const [favorited, setFavorited] = useState(false);
    const [speed, setSpeed] = useState(1.0);
    const [timerModalVisible, setTimerModalVisible] = useState(false);
    const [downloading, setDownloading] = useState(false);

    const { activeOption, setSleepTimer } = useSleepTimer();

    const { syncedLines, plainLyrics, activeLineIndex, loading } = useSyncedLyrics(
        showLyrics ? currentTrack : null,
        position
    );

    useEffect(() => {
        let active = true;
        if (!currentTrack) {
            setFavorited(false);
            return;
        }
        isFavorite(currentTrack.id).then((res) => {
            if (active) setFavorited(res);
        });
        return () => {
            active = false;
        };
    }, [currentTrack?.id]);

    const handleToggleFavorite = async () => {
        if (!currentTrack) return;
        const next = await toggleFavorite(currentTrack);
        setFavorited(next);
    };

    const SPEEDS = [0.75, 1.0, 1.25, 1.5, 2.0];
    const handleCycleSpeed = async () => {
        const nextSpeed = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length];
        setSpeed(nextSpeed);
        await setPlaybackRate(nextSpeed);
    };

    const handleDownload = async () => {
        if (!currentTrack || downloading) return;
        setDownloading(true);
        try {
            await downloadTrackOffline(currentTrack);
        } catch (error) {
            console.warn('Download failed:', error);
        } finally {
            setDownloading(false);
        }
    };

    const progressRatio = duration > 0 ? Math.min(1, position / duration) : 0;

    return (
        <SafeAreaView style={styles.container}>
            <View style={styles.header}>
                <TouchableOpacity onPress={() => navigation.goBack()} style={styles.iconBtn}>
                    <ChevronDown size={28} color={COLORS.textPrimary} />
                </TouchableOpacity>
                <Text style={styles.headerLabel}>
                    {showLyrics ? 'SYNCED LYRICS' : 'NOW PLAYING'}
                </Text>
                <TouchableOpacity
                    onPress={() => setShowLyrics((prev) => !prev)}
                    style={styles.iconBtn}
                >
                    <FileText
                        size={22}
                        color={showLyrics ? COLORS.accent : COLORS.textPrimary}
                    />
                </TouchableOpacity>
            </View>

            {showLyrics ? (
                <View style={styles.lyricsContainer}>
                    <SyncedLyricsView
                        syncedLines={syncedLines}
                        plainLyrics={plainLyrics}
                        activeLineIndex={activeLineIndex}
                        loading={loading}
                        onSeekToMs={(ms) => seekTo(ms / 1000)}
                    />
                </View>
            ) : (
                <View style={styles.artworkWrapper}>
                    {currentTrack?.artworkUrl ? (
                        <Image
                            source={{ uri: currentTrack.artworkUrl }}
                            style={styles.artwork}
                        />
                    ) : (
                        <View style={[styles.artwork, styles.placeholderArtwork]}>
                            <Music size={72} color={COLORS.primary} />
                        </View>
                    )}
                </View>
            )}

            <View style={styles.metaRow}>
                <View style={styles.metaText}>
                    <Text style={styles.title} numberOfLines={1}>
                        {currentTrack?.title || 'No Track Selected'}
                    </Text>
                    <Text style={styles.artist} numberOfLines={1}>
                        {currentTrack?.artist || 'Select a song to start listening'}
                    </Text>
                </View>
                <TouchableOpacity onPress={handleToggleFavorite} style={styles.iconBtn}>
                    <Heart
                        size={24}
                        color={favorited ? COLORS.accent : COLORS.textSecondary}
                        fill={favorited ? COLORS.accent : 'transparent'}
                    />
                </TouchableOpacity>
            </View>

            <View style={styles.progressContainer}>
                <View style={styles.progressTrack}>
                    <View style={[styles.progressFill, { width: `${progressRatio * 100}%` }]} />
                </View>
                <View style={styles.timeRow}>
                    <Text style={styles.timeText}>{formatTime(position)}</Text>
                    <Text style={styles.timeText}>{formatTime(duration)}</Text>
                </View>
            </View>

            <View style={styles.controlsRow}>
                <TouchableOpacity onPress={toggleShuffle} style={styles.secondaryControl}>
                    <Shuffle
                        size={22}
                        color={shuffle ? COLORS.accent : COLORS.textSecondary}
                    />
                </TouchableOpacity>

                <TouchableOpacity onPress={skipToPrevious} style={styles.secondaryControl}>
                    <SkipBack size={30} color={COLORS.textPrimary} />
                </TouchableOpacity>

                <TouchableOpacity onPress={togglePlayPause} style={styles.playButton}>
                    {isPlaying ? (
                        <Pause size={32} color={COLORS.background} />
                    ) : (
                        <Play size={32} color={COLORS.background} />
                    )}
                </TouchableOpacity>

                <TouchableOpacity onPress={skipToNext} style={styles.secondaryControl}>
                    <SkipForward size={30} color={COLORS.textPrimary} />
                </TouchableOpacity>

                <TouchableOpacity onPress={cycleRepeatMode} style={styles.secondaryControl}>
                    <Repeat
                        size={22}
                        color={repeatMode !== 'off' ? COLORS.accent : COLORS.textSecondary}
                    />
                </TouchableOpacity>
            </View>

            <View style={styles.extraRow}>
                <TouchableOpacity onPress={handleCycleSpeed} style={styles.extraBtn}>
                    <Text style={styles.extraText}>{speed}x</Text>
                </TouchableOpacity>
                <TouchableOpacity
                    onPress={() => setTimerModalVisible(true)}
                    style={styles.extraBtn}
                >
                    <Moon
                        size={18}
                        color={activeOption ? COLORS.accent : COLORS.textSecondary}
                    />
                    <Text style={styles.extraText}>
                        {activeOption === 'end_of_track'
                            ? 'End'
                            : activeOption
                            ? `${activeOption}m`
                            : 'Timer'}
                    </Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={handleDownload} style={styles.extraBtn}>
                    <Download
                        size={18}
                        color={
                            currentTrack?.isOffline
                                ? COLORS.success
                                : COLORS.textSecondary
                        }
                    />
                    <Text style={styles.extraText}>
                        {downloading
                            ? 'Saving...'
                            : currentTrack?.isOffline
                            ? 'Offline'
                            : 'Save'}
                    </Text>
                </TouchableOpacity>
            </View>

            <SleepTimerModal
                visible={timerModalVisible}
                activeOption={activeOption}
                onSelect={setSleepTimer}
                onClose={() => setTimerModalVisible(false)}
            />
        </SafeAreaView>
    );
};

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: COLORS.background,
        paddingHorizontal: SPACING.lg,
        justifyContent: 'space-between',
        paddingBottom: SPACING.xl,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingTop: SPACING.sm,
    },
    iconBtn: {
        width: 40,
        height: 40,
        alignItems: 'center',
        justifyContent: 'center',
    },
    headerLabel: {
        color: COLORS.primary,
        fontSize: 12,
        fontWeight: '700',
        letterSpacing: 1.5,
    },
    lyricsContainer: {
        flex: 1,
        marginVertical: SPACING.md,
        backgroundColor: COLORS.surface,
        borderRadius: BORDER_RADIUS.lg,
        borderWidth: 1,
        borderColor: COLORS.divider,
    },
    artworkWrapper: {
        alignItems: 'center',
        justifyContent: 'center',
        marginVertical: SPACING.lg,
    },
    artwork: {
        width: 280,
        height: 280,
        borderRadius: BORDER_RADIUS.xl,
        borderWidth: 1,
        borderColor: COLORS.primary,
    },
    placeholderArtwork: {
        backgroundColor: COLORS.surface,
        alignItems: 'center',
        justifyContent: 'center',
    },
    metaRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: SPACING.md,
    },
    metaText: {
        flex: 1,
        marginRight: SPACING.sm,
    },
    title: {
        color: COLORS.textPrimary,
        fontSize: 22,
        fontWeight: '700',
        marginBottom: 4,
    },
    artist: {
        color: COLORS.textSecondary,
        fontSize: 15,
    },
    progressContainer: {
        marginBottom: SPACING.lg,
    },
    progressTrack: {
        height: 4,
        backgroundColor: COLORS.divider,
        borderRadius: BORDER_RADIUS.round,
        overflow: 'hidden',
    },
    progressFill: {
        height: '100%',
        backgroundColor: COLORS.primary,
    },
    timeRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        marginTop: SPACING.xs,
    },
    timeText: {
        color: COLORS.textSecondary,
        fontSize: 12,
    },
    controlsRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: SPACING.sm,
    },
    secondaryControl: {
        padding: SPACING.sm,
    },
    playButton: {
        width: 68,
        height: 68,
        borderRadius: BORDER_RADIUS.round,
        backgroundColor: COLORS.primary,
        alignItems: 'center',
        justifyContent: 'center',
    },
    extraRow: {
        flexDirection: 'row',
        justifyContent: 'space-around',
        alignItems: 'center',
        marginTop: SPACING.md,
    },
    extraBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingVertical: 6,
        paddingHorizontal: SPACING.md,
        borderRadius: BORDER_RADIUS.round,
        backgroundColor: COLORS.surface,
        borderWidth: 1,
        borderColor: COLORS.divider,
    },
    extraText: {
        color: COLORS.textSecondary,
        fontSize: 12,
        fontWeight: '600',
    },
});

export default NowPlayingScreen;
