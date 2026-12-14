import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
    ActivityIndicator,
    FlatList,
    Image,
    Pressable,
    StatusBar,
    StyleSheet,
    Text,
    View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRoute } from '@react-navigation/native';
import { ArrowLeft, Bookmark, Check, Download, Music, Play, Shuffle } from 'lucide-react-native';
import { getSaavnAlbumSongs, SaavnSong } from '../api/saavn';
import { getYTAlbumTracks, YTTrack } from '../api/ytmusic';
import TrackRow from '../components/track/TrackRow';
import { useTrackActionSheet } from '../components/track/TrackActionSheet';
import { BORDER_RADIUS } from '../config/theme';
import { getSavedAlbumTracks, isAlbumSaved, saveAlbum, unsaveAlbum } from '../db/queries/albums';
import { getPlaylistTracks } from '../db/queries/playlists';
import { useTheme } from '../hooks/useTheme';
import { UnifiedTrack } from '../providers/types';
import { playNext, playTrack } from '../services/AudioPlayerService';
import { downloadTrackOffline } from '../services/DownloadService';
import { FeedAlbum } from '../services/HomeFeedService';
import { usePlayerStore } from '../store/playerStore';
import { decodeEntities, resizeArtwork } from '../utils/text';
import { tapHaptic } from '../utils/haptics';

interface DetailParams {
    playlistId?: string;
    title: string;
    description?: string;
    tracks?: UnifiedTrack[];
    album?: FeedAlbum;
}

const saavnToUnified = (s: SaavnSong): UnifiedTrack => {
    const artistsArr = s.more_info?.artistMap?.primary_artists ?? s.more_info?.artistMap?.artists;
    const artist =
        Array.isArray(artistsArr) && artistsArr.length > 0
            ? artistsArr.map((a) => decodeEntities(a.name)).filter(Boolean).join(', ')
            : decodeEntities(s.primary_artists ?? s.subtitle ?? s.more_info?.singers ?? '');
    return {
        id: `saavn:${s.id}`,
        providerId: 'saavn',
        providerTrackId: s.id,
        title: decodeEntities(s.title ?? s.song),
        artist,
        album: decodeEntities(s.more_info?.album ?? s.album),
        duration: Number(s.more_info?.duration ?? s.duration ?? 0),
        artworkUrl: resizeArtwork(s.image, 500),
        language: s.language ?? 'unknown',
        encryptedMediaUrl: s.more_info?.encrypted_media_url ?? s.encrypted_media_url,
        hasHighQuality: s.more_info?.['320kbps'] === 'true',
    };
};

const ytToUnified = (yt: YTTrack): UnifiedTrack => ({
    id: `ytmusic:${yt.videoId}`,
    providerId: 'ytmusic',
    providerTrackId: yt.videoId,
    title: yt.title,
    artist: yt.artist,
    album: yt.album,
    duration: yt.durationSec,
    artworkUrl: yt.thumbnail,
    language: 'unknown',
});

const PlaylistDetailScreen = () => {
    const navigation = useNavigation<any>();
    const route = useRoute<any>();
    const theme = useTheme();
    const currentId = usePlayerStore((s) => s.currentTrack?.id);

    const params: DetailParams = route.params ?? { title: 'Playlist' };
    const [tracks, setTracks] = useState<UnifiedTrack[]>(params.tracks ?? []);
    const [loading, setLoading] = useState(!params.tracks || params.tracks.length === 0);
    const [albumSaved, setAlbumSaved] = useState(false);
    const [downloadedIds, setDownloadedIds] = useState<Set<string>>(new Set());
    const [downloadingAll, setDownloadingAll] = useState(false);
    const { openSheet, sheet } = useTrackActionSheet();
    /** Only rows of a user playlist (loaded from SQLite by id) can be removed from it. */
    const userPlaylistId = params.playlistId;

    // Stable row callbacks: rows are React.memo'd, so nothing here may change identity per render.
    const tracksRef = useRef(tracks);
    tracksRef.current = tracks;

    useEffect(() => {
        let active = true;
        if (params.album) {
            isAlbumSaved(params.album.id)
                .then((saved) => active && setAlbumSaved(saved))
                .catch(() => undefined);
        }

        if (params.tracks && params.tracks.length > 0) {
            setTracks(params.tracks);
            setLoading(false);
            return;
        }

        (async () => {
            setLoading(true);
            try {
                if (params.playlistId) {
                    const list = await getPlaylistTracks(params.playlistId);
                    if (active) setTracks(list);
                } else if (params.album) {
                    const cached = await getSavedAlbumTracks(params.album.id);
                    if (cached.length > 0 && active) {
                        setTracks(cached);
                        setLoading(false);
                    }
                    if (params.album.providerId === 'saavn') {
                        const res = await getSaavnAlbumSongs(
                            params.album.providerAlbumId,
                            params.album.token
                        );
                        if (active && res.tracks.length > 0) {
                            setTracks(res.tracks.map(saavnToUnified));
                        }
                    } else {
                        const res = await getYTAlbumTracks(params.album.providerAlbumId);
                        if (active && res.tracks.length > 0) {
                            setTracks(res.tracks.map(ytToUnified));
                        }
                    }
                }
            } catch (error) {
                console.warn('Failed to load detail tracks:', error);
            } finally {
                if (active) setLoading(false);
            }
        })();

        return () => {
            active = false;
        };
    }, [params.playlistId, params.album?.id]);

    const handleToggleSaveAlbum = async () => {
        if (!params.album) return;
        if (albumSaved) {
            await unsaveAlbum(params.album.id);
            setAlbumSaved(false);
        } else {
            await saveAlbum(
                {
                    id: params.album.id,
                    providerId: params.album.providerId,
                    providerAlbumId: params.album.providerAlbumId,
                    title: params.album.title,
                    artist: params.album.artist,
                    artworkUrl: params.album.artworkUrl,
                    year: params.album.year,
                },
                tracks
            );
            setAlbumSaved(true);
        }
    };

    const handlePlayAll = () => {
        if (tracks.length === 0) return;
        void playTrack(tracks[0], tracks);
    };

    const handleShuffleAll = () => {
        if (tracks.length === 0) return;
        const shuffled = [...tracks];
        for (let i = shuffled.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
        }
        void playTrack(shuffled[0], shuffled);
    };

    const handleDownloadTrack = async (track: UnifiedTrack) => {
        try {
            await downloadTrackOffline(track);
            setDownloadedIds((prev) => new Set(prev).add(track.id));
        } catch (error) {
            console.warn('Track download failed:', error);
        }
    };

    const handleDownloadAll = async () => {
        if (downloadingAll || tracks.length === 0) return;
        setDownloadingAll(true);
        try {
            for (const track of tracks) {
                await handleDownloadTrack(track);
            }
        } finally {
            setDownloadingAll(false);
        }
    };

    const handlePressTrack = useCallback((track: UnifiedTrack) => {
        void playTrack(track, tracksRef.current);
    }, []);

    const handleSwipeQueue = useCallback((track: UnifiedTrack) => {
        tapHaptic();
        void playNext(track); // shows the "Playing next" toast immediately
    }, []);

    const handleMorePress = useCallback(
        (track: UnifiedTrack) =>
            openSheet(track, {
                onDownloaded: (t) => setDownloadedIds((prev) => new Set(prev).add(t.id)),
                playlistId: userPlaylistId,
                // Row disappears immediately; the sheet already deleted it from SQLite.
                onRemovedFromPlaylist: (t) => setTracks((prev) => prev.filter((x) => x.id !== t.id)),
            }),
        [openSheet, userPlaylistId]
    );

    const renderTrack = useCallback(
        ({ item }: { item: UnifiedTrack }) => (
            <TrackRow
                track={item}
                isActive={currentId === item.id}
                isDownloaded={Boolean(item.isOffline) || downloadedIds.has(item.id)}
                onPress={handlePressTrack}
                onMorePress={handleMorePress}
                onSwipeRight={handleSwipeQueue}
            />
        ),
        [currentId, downloadedIds, handlePressTrack, handleMorePress, handleSwipeQueue]
    );

    const keyExtractor = useCallback((item: UnifiedTrack) => item.id, []);

    const heroArt = params.album?.artworkUrl ?? tracks[0]?.artworkUrl;

    return (
        <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]} edges={['top']}>
            <StatusBar barStyle={theme.statusBarStyle} />
            <View style={styles.navBar}>
                <Pressable onPress={() => navigation.goBack()} style={styles.navBtn} hitSlop={8}>
                    <ArrowLeft size={24} color={theme.accent} />
                </Pressable>
                <View style={styles.navRight}>
                    {params.album && (
                        <Pressable
                            onPress={handleToggleSaveAlbum}
                            style={[
                                styles.iconPill,
                                { backgroundColor: albumSaved ? theme.accentSoft : theme.surface },
                            ]}
                            hitSlop={8}
                        >
                            {albumSaved ? (
                                <Check size={18} color={theme.accent} />
                            ) : (
                                <Bookmark size={18} color={theme.accent} />
                            )}
                            <Text style={[styles.iconPillText, { color: theme.accent }]}>
                                {albumSaved ? 'Saved' : 'Save'}
                            </Text>
                        </Pressable>
                    )}
                    <Pressable
                        onPress={handleDownloadAll}
                        style={[styles.navBtn, { backgroundColor: theme.surface, borderRadius: 20 }]}
                        hitSlop={8}
                    >
                        <Download size={18} color={downloadingAll ? theme.accent : theme.textPrimary} />
                    </Pressable>
                </View>
            </View>

            {loading && tracks.length === 0 ? (
                <ActivityIndicator style={styles.loader} color={theme.accent} />
            ) : (
                <FlatList
                    data={tracks}
                    keyExtractor={keyExtractor}
                    renderItem={renderTrack}
                    windowSize={5}
                    maxToRenderPerBatch={10}
                    initialNumToRender={12}
                    updateCellsBatchingPeriod={50}
                    removeClippedSubviews
                    contentContainerStyle={styles.listContent}
                    ListHeaderComponent={
                        <View style={styles.hero}>
                            {heroArt ? (
                                <Image
                                    source={{ uri: heroArt }}
                                    style={[styles.heroArt, { backgroundColor: theme.surface }]}
                                />
                            ) : (
                                <View
                                    style={[
                                        styles.heroArt,
                                        styles.heroPlaceholder,
                                        { backgroundColor: theme.surface },
                                    ]}
                                >
                                    <Music size={56} color={theme.textSecondary} />
                                </View>
                            )}
                            <Text style={[styles.heroTitle, { color: theme.textPrimary }]}>
                                {params.title}
                            </Text>
                            {params.description ? (
                                <Text style={[styles.heroSub, { color: theme.accent }]}>
                                    {params.description}
                                </Text>
                            ) : null}
                            <View style={styles.actionRow}>
                                <Pressable
                                    style={[styles.actionBtn, { backgroundColor: theme.surface }]}
                                    onPress={handlePlayAll}
                                >
                                    <Play size={18} color={theme.accent} fill={theme.accent} />
                                    <Text style={[styles.actionText, { color: theme.accent }]}>Play</Text>
                                </Pressable>
                                <Pressable
                                    style={[styles.actionBtn, { backgroundColor: theme.surface }]}
                                    onPress={handleShuffleAll}
                                >
                                    <Shuffle size={18} color={theme.accent} />
                                    <Text style={[styles.actionText, { color: theme.accent }]}>Shuffle</Text>
                                </Pressable>
                            </View>
                        </View>
                    }
                    ListEmptyComponent={
                        <Text style={[styles.emptyText, { color: theme.textSecondary }]}>
                            No songs found.
                        </Text>
                    }
                />
            )}
            {sheet}
        </SafeAreaView>
    );
};

const styles = StyleSheet.create({
    container: { flex: 1 },
    navBar: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 14,
        paddingVertical: 6,
    },
    navBtn: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center' },
    navRight: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    iconPill: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingHorizontal: 12,
        height: 36,
        borderRadius: BORDER_RADIUS.round,
    },
    iconPillText: { fontSize: 14, fontWeight: '700' },
    loader: { marginTop: 64 },
    listContent: { paddingHorizontal: 20, paddingBottom: 40 },
    hero: { alignItems: 'center', paddingTop: 8, paddingBottom: 20 },
    heroArt: { width: 220, height: 220, borderRadius: 14 },
    heroPlaceholder: { alignItems: 'center', justifyContent: 'center' },
    heroTitle: { fontSize: 24, fontWeight: '800', textAlign: 'center', marginTop: 16 },
    heroSub: { fontSize: 16, fontWeight: '600', textAlign: 'center', marginTop: 4 },
    actionRow: { flexDirection: 'row', gap: 12, marginTop: 18, width: '100%' },
    actionBtn: {
        flex: 1,
        height: 46,
        borderRadius: BORDER_RADIUS.md,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
    },
    actionText: { fontSize: 16, fontWeight: '700' },
    emptyText: { fontSize: 15, textAlign: 'center', marginTop: 40 },
});

export default PlaylistDetailScreen;
