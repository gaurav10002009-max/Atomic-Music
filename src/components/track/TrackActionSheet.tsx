import React, { useCallback, useEffect, useState } from 'react';
import {
    Image,
    Modal,
    Platform,
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    ToastAndroid,
    View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
    ArrowLeft,
    CheckCircle2,
    ChevronsDown,
    Download,
    ListMusic,
    Music,
    Plus,
    SkipForward,
    Star,
    Trash2,
} from 'lucide-react-native';
import * as playlistsDb from '../../db/queries/playlists';
import {
    createPlaylist,
    getPlaylists,
    isFavorite,
    PlaylistRecord,
    removeTrackFromPlaylist,
    toggleFavorite,
} from '../../db/queries/playlists';
import { getStoredLocalPath } from '../../db/queries/tracks';
import { useTheme } from '../../hooks/useTheme';
import { UnifiedTrack } from '../../providers/types';
import { playLast, playNext } from '../../services/AudioPlayerService';
import { downloadTrackOffline } from '../../services/DownloadService';
import { tapHaptic } from '../../utils/haptics';

export interface TrackSheetOptions {
    /** When given, a downloaded track shows "Remove Download". */
    onRemoveDownload?: (track: UnifiedTrack) => void;
    /** Called after a download triggered from the sheet finishes. */
    onDownloaded?: (track: UnifiedTrack) => void;
    /**
     * Set when the sheet is opened from inside a user playlist. Adds a "Remove from Playlist" action that
     * deletes the row from that playlist in SQLite and then calls `onRemovedFromPlaylist`.
     */
    playlistId?: string;
    onRemovedFromPlaylist?: (track: UnifiedTrack) => void;
}

interface SheetState {
    track: UnifiedTrack;
    options: TrackSheetOptions;
}

const toast = (message: string) => {
    if (Platform.OS === 'android') ToastAndroid.show(message, ToastAndroid.SHORT);
    else console.log(message);
};

/** Adds a track to a playlist using whichever add helper the playlists query module exposes. */
const addTrackToPlaylist = async (playlistId: string, track: UnifiedTrack) => {
    const db = playlistsDb as any;
    const fn = db.addTrackToPlaylist ?? db.addToPlaylist;
    if (typeof fn !== 'function') throw new Error('No add-to-playlist helper found in db/queries/playlists');
    await fn(playlistId, track);
};

const TrackActionSheet: React.FC<{ state: SheetState | null; onClose: () => void }> = ({ state, onClose }) => {
    const theme = useTheme();
    const insets = useSafeAreaInsets();
    const track = state?.track;
    const [favorited, setFavorited] = useState(false);
    const [downloaded, setDownloaded] = useState(false);
    const [view, setView] = useState<'actions' | 'playlists'>('actions');
    const [playlists, setPlaylists] = useState<PlaylistRecord[]>([]);
    const [newName, setNewName] = useState('');

    useEffect(() => {
        let active = true;
        setView('actions');
        setNewName('');
        if (!track) return;
        isFavorite(track.id)
            .then((v) => active && setFavorited(v))
            .catch(() => undefined);
        getStoredLocalPath(track.id)
            .then((p) => active && setDownloaded(p !== null))
            .catch(() => undefined);
        return () => {
            active = false;
        };
    }, [track?.id]);

    const openPlaylists = useCallback(async () => {
        setView('playlists');
        try {
            setPlaylists(await getPlaylists());
        } catch {
            setPlaylists([]);
        }
    }, []);

    if (!state || !track) return null;
    const { options } = state;

    const run = (action: () => void | Promise<void>) => () => {
        onClose();
        void Promise.resolve(action()).catch((e) => toast(String(e?.message ?? e)));
    };

    const handleFavorite = run(async () => {
        tapHaptic();
        const now = await toggleFavorite(track);
        toast(now ? 'Added to Favorites' : 'Removed from Favorites');
    });

    const handleRemoveFromPlaylist = run(async () => {
        if (!options.playlistId) return;
        await removeTrackFromPlaylist(options.playlistId, track.id);
        tapHaptic();
        options.onRemovedFromPlaylist?.(track);
        toast('Removed from playlist');
    });

    const handleDownload = run(async () => {
        if (downloaded) {
            options.onRemoveDownload?.(track);
            return;
        }
        toast('Downloading…');
        await downloadTrackOffline(track);
        toast('Downloaded');
        options.onDownloaded?.(track);
    });

    const addTo = async (playlistId: string, title: string) => {
        onClose();
        try {
            await addTrackToPlaylist(playlistId, track);
            toast(`Added to ${title}`);
        } catch (error: any) {
            toast(`Couldn't add to playlist: ${error?.message ?? error}`);
        }
    };

    const createAndAdd = async () => {
        const name = newName.trim();
        if (!name) return;
        try {
            await createPlaylist(name);
            const list = await getPlaylists();
            const created = [...list].reverse().find((p) => p.title === name);
            if (created) await addTo(created.id, created.title);
            else onClose();
        } catch (error: any) {
            toast(`Couldn't create playlist: ${error?.message ?? error}`);
        }
    };

    const actions: { key: string; label: string; icon: React.ReactNode; onPress: () => void; destructive?: boolean }[] = [
        {
            key: 'next',
            label: 'Play Next',
            icon: <SkipForward size={22} color={theme.textPrimary} />,
            onPress: run(() => {
                tapHaptic();
                return playNext(track);
            }),
        },
        {
            key: 'last',
            label: 'Play Last',
            icon: <ChevronsDown size={22} color={theme.textPrimary} />,
            onPress: run(() => {
                tapHaptic();
                return playLast(track);
            }),
        },
        {
            key: 'playlist',
            label: 'Add to Playlist',
            icon: <ListMusic size={22} color={theme.textPrimary} />,
            onPress: () => void openPlaylists(),
        },
        ...(options.playlistId
            ? [
                  {
                      key: 'remove-from-playlist',
                      label: 'Remove from Playlist',
                      icon: <Trash2 size={22} color={theme.error} />,
                      onPress: handleRemoveFromPlaylist,
                      destructive: true,
                  },
              ]
            : []),
        {
            key: 'favorite',
            label: favorited ? 'Remove from Favorites' : 'Favorite',
            icon: (
                <Star
                    size={22}
                    color={favorited ? theme.accent : theme.textPrimary}
                    fill={favorited ? theme.accent : 'transparent'}
                />
            ),
            onPress: handleFavorite,
        },
        {
            key: 'download',
            label: downloaded ? (options.onRemoveDownload ? 'Remove Download' : 'Downloaded') : 'Download',
            icon: downloaded ? (
                options.onRemoveDownload ? (
                    <Trash2 size={22} color={theme.error} />
                ) : (
                    <CheckCircle2 size={22} color={theme.accent} />
                )
            ) : (
                <Download size={22} color={theme.textPrimary} />
            ),
            onPress: downloaded && !options.onRemoveDownload ? onClose : handleDownload,
        },
    ];

    return (
        <Modal visible transparent animationType="slide" statusBarTranslucent onRequestClose={onClose}>
            <Pressable style={styles.scrim} onPress={onClose} />
            <View
                style={[
                    styles.sheet,
                    { backgroundColor: theme.surface, paddingBottom: Math.max(insets.bottom, 16) },
                ]}
            >
                <View style={[styles.grabber, { backgroundColor: theme.divider }]} />
                <View style={styles.trackHeader}>
                    {track.artworkUrl ? (
                        <Image source={{ uri: track.artworkUrl }} style={styles.art} />
                    ) : (
                        <View style={[styles.art, styles.center, { backgroundColor: theme.surfaceElevated }]}>
                            <Music size={22} color={theme.textSecondary} />
                        </View>
                    )}
                    <View style={{ flex: 1 }}>
                        <Text style={[styles.trackTitle, { color: theme.textPrimary }]} numberOfLines={1}>
                            {track.title}
                        </Text>
                        <Text style={[styles.trackArtist, { color: theme.textSecondary }]} numberOfLines={1}>
                            {track.artist}
                        </Text>
                    </View>
                </View>
                <View style={[styles.sep, { backgroundColor: theme.divider }]} />

                {view === 'actions' ? (
                    actions.map((a) => (
                        <Pressable key={a.key} style={styles.action} onPress={a.onPress}>
                            <Text
                                style={[
                                    styles.actionLabel,
                                    {
                                        color:
                                            a.destructive || (a.key === 'download' && downloaded && options.onRemoveDownload)
                                                ? theme.error
                                                : theme.textPrimary,
                                    },
                                ]}
                            >
                                {a.label}
                            </Text>
                            {a.icon}
                        </Pressable>
                    ))
                ) : (
                    <View style={{ maxHeight: 360 }}>
                        <Pressable style={styles.backRow} onPress={() => setView('actions')}>
                            <ArrowLeft size={20} color={theme.accent} />
                            <Text style={[styles.backText, { color: theme.accent }]}>Add to Playlist</Text>
                        </Pressable>
                        <View style={[styles.createRow, { backgroundColor: theme.surfaceElevated }]}>
                            <TextInput
                                style={[styles.input, { color: theme.textPrimary }]}
                                placeholder="New playlist"
                                placeholderTextColor={theme.textSecondary}
                                value={newName}
                                onChangeText={setNewName}
                                onSubmitEditing={createAndAdd}
                                selectionColor={theme.accent}
                            />
                            <Pressable onPress={createAndAdd} hitSlop={8}>
                                <Plus size={22} color={theme.accent} />
                            </Pressable>
                        </View>
                        <ScrollView keyboardShouldPersistTaps="handled">
                            {playlists.map((p) => (
                                <Pressable key={p.id} style={styles.action} onPress={() => void addTo(p.id, p.title)}>
                                    <Text style={[styles.actionLabel, { color: theme.textPrimary }]} numberOfLines={1}>
                                        {p.title}
                                    </Text>
                                    <ListMusic size={20} color={theme.textSecondary} />
                                </Pressable>
                            ))}
                            {playlists.length === 0 && (
                                <Text style={[styles.empty, { color: theme.textSecondary }]}>
                                    No playlists yet. Create one above.
                                </Text>
                            )}
                        </ScrollView>
                    </View>
                )}
            </View>
        </Modal>
    );
};

/** Local sheet state: `openSheet(track)` and render `{sheet}` once in the screen. */
export const useTrackActionSheet = () => {
    const [state, setState] = useState<SheetState | null>(null);
    const openSheet = useCallback(
        (track: UnifiedTrack, options: TrackSheetOptions = {}) => setState({ track, options }),
        []
    );
    const close = useCallback(() => setState(null), []);
    const sheet = <TrackActionSheet state={state} onClose={close} />;
    return { openSheet, sheet };
};

const styles = StyleSheet.create({
    scrim: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)' },
    sheet: { borderTopLeftRadius: 20, borderTopRightRadius: 20, paddingHorizontal: 20, paddingTop: 8 },
    grabber: { alignSelf: 'center', width: 38, height: 5, borderRadius: 3, marginBottom: 12 },
    trackHeader: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingBottom: 12 },
    art: { width: 52, height: 52, borderRadius: 8 },
    center: { alignItems: 'center', justifyContent: 'center' },
    trackTitle: { fontSize: 17, fontWeight: '700' },
    trackArtist: { fontSize: 14, marginTop: 2 },
    sep: { height: StyleSheet.hairlineWidth, marginBottom: 4 },
    action: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        height: 54,
    },
    actionLabel: { fontSize: 17, fontWeight: '500', flex: 1 },
    backRow: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 44 },
    backText: { fontSize: 16, fontWeight: '700' },
    createRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        height: 44,
        borderRadius: 12,
        paddingHorizontal: 14,
        marginBottom: 6,
    },
    input: { flex: 1, fontSize: 16, paddingVertical: 0 },
    empty: { fontSize: 14, textAlign: 'center', paddingVertical: 20 },
});

export default TrackActionSheet;
