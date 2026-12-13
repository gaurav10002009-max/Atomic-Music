import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
    ActivityIndicator,
    FlatList,
    Image,
    Pressable,
    ScrollView,
    StatusBar,
    StyleSheet,
    Text,
    TextInput,
    View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { ArrowUpLeft, Clock, Disc3, Mic, MicOff, Search as SearchIcon, X } from 'lucide-react-native';
import { ExpoSpeechRecognitionModule, useSpeechRecognitionEvent } from 'expo-speech-recognition';
import TrackListItem from '../components/track/TrackListItem';
import { SaavnAlbum, searchSaavnAlbums } from '../api/saavn';
import { getYTSearchSuggestions } from '../api/ytmusic';
import { BORDER_RADIUS, SPACING } from '../config/theme';
import {
    addSearchHistory,
    clearSearchHistory,
    getSearchHistory,
    removeSearchHistoryItem,
} from '../db/queries/searchHistory';
import { useTheme } from '../hooks/useTheme';
import { providerRegistry } from '../providers/ProviderRegistry';
import { UnifiedTrack } from '../providers/types';
import { playTrack } from '../services/AudioPlayerService';
import { FeedAlbum } from '../services/HomeFeedService';
import { prefetchStreams } from '../services/StreamResolver';
import { usePlayerStore } from '../store/playerStore';

const LANGUAGES = ['All', 'Hindi', 'English', 'Punjabi', 'Tamil', 'Telugu', 'Bengali', 'Marathi'];

const GENRE_CARDS: { title: string; query: string; color: string }[] = [
    { title: 'Bollywood Hits', query: 'Bollywood Top Hits', color: '#FA2D48' },
    { title: 'Pop', query: 'Pop Hits', color: '#0A84FF' },
    { title: 'Punjabi Beats', query: 'Punjabi Hits', color: '#FF9F0A' },
    { title: 'Hip-Hop & Rap', query: 'Hip Hop Rap Hits', color: '#BF5AF2' },
    { title: 'Chill & Lo-Fi', query: 'Lofi Chill Beats', color: '#30D158' },
    { title: 'Romantic', query: 'Romantic Hindi Songs', color: '#FF375F' },
    { title: 'Workout', query: 'Workout Gym Motivation Music', color: '#FF6B00' },
    { title: 'Indie India', query: 'Indian Indie Music', color: '#5E5CE6' },
    { title: '90s Nostalgia', query: '90s Bollywood Evergreen', color: '#AC8E68' },
    { title: 'Party & EDM', query: 'EDM Party Dance Hits', color: '#00C7BE' },
];

const SearchScreen = () => {
    const navigation = useNavigation<any>();
    const theme = useTheme();
    const currentId = usePlayerStore((s) => s.currentTrack?.id);

    const [query, setQuery] = useState('');
    const [selectedLang, setSelectedLang] = useState('All');
    const [results, setResults] = useState<UnifiedTrack[]>([]);
    const [albums, setAlbums] = useState<SaavnAlbum[]>([]);
    const [suggestions, setSuggestions] = useState<string[]>([]);
    const [history, setHistory] = useState<string[]>([]);
    const [loading, setLoading] = useState(false);
    const [searched, setSearched] = useState(false);
    const [listening, setListening] = useState(false);
    const [voiceError, setVoiceError] = useState<string | null>(null);
    const requestId = useRef(0);

    const loadHistory = useCallback(async () => {
        setHistory(await getSearchHistory(12));
    }, []);

    useFocusEffect(
        useCallback(() => {
            void loadHistory();
        }, [loadHistory])
    );

    useSpeechRecognitionEvent('start', () => {
        setListening(true);
        setVoiceError(null);
    });
    useSpeechRecognitionEvent('end', () => {
        setListening(false);
    });
    useSpeechRecognitionEvent('result', (event) => {
        const transcript = event.results?.[0]?.transcript?.trim();
        if (transcript) {
            setQuery(transcript);
            if (event.isFinal) {
                void addSearchHistory(transcript).then(loadHistory);
            }
        }
    });
    useSpeechRecognitionEvent('error', (event) => {
        setListening(false);
        if (event.error !== 'aborted' && event.error !== 'no-speech') {
            setVoiceError(event.message || 'Voice search unavailable');
        }
    });

    const toggleVoiceSearch = async () => {
        setVoiceError(null);
        try {
            if (listening) {
                ExpoSpeechRecognitionModule.stop();
                return;
            }
            const perm = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
            if (!perm.granted) {
                setVoiceError('Microphone permission is required for voice search.');
                return;
            }
            ExpoSpeechRecognitionModule.start({
                lang: 'en-IN',
                interimResults: true,
                maxAlternatives: 1,
                continuous: false,
            });
        } catch {
            setListening(false);
            setVoiceError('Voice search is not supported on this device.');
        }
    };

    useEffect(() => {
        const trimmed = query.trim();
        if (trimmed.length < 2) {
            requestId.current++;
            setResults([]);
            setAlbums([]);
            setSuggestions([]);
            setSearched(false);
            setLoading(false);
            return;
        }
        const id = ++requestId.current;
        setLoading(true);
        const effectiveQuery =
            selectedLang !== 'All' && !trimmed.toLowerCase().includes(selectedLang.toLowerCase())
                ? `${trimmed} ${selectedLang}`
                : trimmed;

        const timer = setTimeout(async () => {
            try {
                const [foundTracks, foundAlbums, liveSuggestions] = await Promise.all([
                    providerRegistry.search(effectiveQuery),
                    searchSaavnAlbums(effectiveQuery, 8).catch(() => [] as SaavnAlbum[]),
                    getYTSearchSuggestions(trimmed),
                ]);
                if (id !== requestId.current) return;
                setResults(foundTracks);
                setAlbums(foundAlbums);
                setSuggestions(liveSuggestions);
                setSearched(true);
                prefetchStreams(foundTracks.slice(0, 3));
            } catch (error) {
                console.warn('Search failed:', error);
                if (id === requestId.current) {
                    setResults([]);
                    setAlbums([]);
                }
            } finally {
                if (id === requestId.current) setLoading(false);
            }
        }, 320);
        return () => clearTimeout(timer);
    }, [query, selectedLang]);

    const filteredResults = useMemo(() => {
        if (selectedLang === 'All') return results;
        const langLower = selectedLang.toLowerCase();
        const matching = results.filter(
            (t) => !t.language || t.language === 'unknown' || t.language.toLowerCase() === langLower
        );
        return matching.length > 0 ? matching : results;
    }, [results, selectedLang]);

    const commitSearch = (text: string) => {
        const trimmed = text.trim();
        if (trimmed.length < 2) return;
        setQuery(trimmed);
        void addSearchHistory(trimmed).then(loadHistory);
    };

    const handleClearHistory = async () => {
        await clearSearchHistory();
        setHistory([]);
    };

    const handleRemoveHistory = async (item: string) => {
        await removeSearchHistoryItem(item);
        setHistory((prev) => prev.filter((h) => h !== item));
    };

    const openAlbum = (a: SaavnAlbum) => {
        const feedAlbum: FeedAlbum = {
            id: `saavn_album:${a.id}`,
            providerId: 'saavn',
            providerAlbumId: a.id,
            title: a.title,
            artist: a.artist,
            artworkUrl: a.image,
            year: a.year,
            token: a.token,
        };
        navigation.navigate('PlaylistDetail', {
            title: a.title,
            description: a.artist,
            album: feedAlbum,
        });
    };

    const showEmptyState = query.trim().length < 2;

    return (
        <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]} edges={['top']}>
            <StatusBar barStyle={theme.statusBarStyle} />
            <Text style={[styles.title, { color: theme.textPrimary }]}>Search</Text>

            <View style={[styles.searchBox, { backgroundColor: theme.surface }]}>
                <SearchIcon size={18} color={theme.textSecondary} />
                <TextInput
                    style={[styles.input, { color: theme.textPrimary }]}
                    placeholder="Artists, Songs, Lyrics and More"
                    placeholderTextColor={theme.textSecondary}
                    value={query}
                    onChangeText={setQuery}
                    onSubmitEditing={() => commitSearch(query)}
                    autoCorrect={false}
                    returnKeyType="search"
                    selectionColor={theme.accent}
                />
                {query.length > 0 && (
                    <Pressable onPress={() => setQuery('')} hitSlop={8}>
                        <X size={18} color={theme.textSecondary} />
                    </Pressable>
                )}
                <Pressable
                    onPress={toggleVoiceSearch}
                    style={[styles.micBtn, listening && { backgroundColor: theme.accent }]}
                    hitSlop={8}
                >
                    {listening ? (
                        <MicOff size={17} color="#FFFFFF" />
                    ) : (
                        <Mic size={18} color={theme.accent} />
                    )}
                </Pressable>
            </View>

            {listening && (
                <View style={[styles.voiceBanner, { backgroundColor: theme.accentSoft }]}>
                    <Mic size={16} color={theme.accent} />
                    <Text style={[styles.voiceText, { color: theme.accent }]}>
                        Listening (English / Hindi)... Speak now
                    </Text>
                </View>
            )}
            {voiceError && (
                <Text style={[styles.voiceError, { color: theme.error }]}>{voiceError}</Text>
            )}

            <View style={styles.langRowWrap}>
                <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.langRow}
                >
                    {LANGUAGES.map((lang) => {
                        const active = selectedLang === lang;
                        return (
                            <Pressable
                                key={lang}
                                onPress={() => setSelectedLang(lang)}
                                style={[
                                    styles.langChip,
                                    { backgroundColor: active ? theme.accent : theme.surface },
                                ]}
                            >
                                <Text
                                    style={[
                                        styles.langChipText,
                                        { color: active ? '#FFFFFF' : theme.textSecondary },
                                    ]}
                                >
                                    {lang}
                                </Text>
                            </Pressable>
                        );
                    })}
                </ScrollView>
            </View>

            {showEmptyState ? (
                <ScrollView
                    showsVerticalScrollIndicator={false}
                    contentContainerStyle={styles.browseContent}
                    keyboardShouldPersistTaps="handled"
                >
                    {history.length > 0 && (
                        <View style={styles.historySection}>
                            <View style={styles.sectionHeader}>
                                <Text style={[styles.sectionTitle, { color: theme.textPrimary }]}>
                                    Recent Searches
                                </Text>
                                <Pressable onPress={handleClearHistory} hitSlop={8}>
                                    <Text style={[styles.clearText, { color: theme.accent }]}>Clear</Text>
                                </Pressable>
                            </View>
                            {history.map((item) => (
                                <Pressable
                                    key={item}
                                    style={[styles.historyRow, { borderBottomColor: theme.divider }]}
                                    onPress={() => commitSearch(item)}
                                >
                                    <Clock size={16} color={theme.textSecondary} />
                                    <Text
                                        style={[styles.historyText, { color: theme.textPrimary }]}
                                        numberOfLines={1}
                                    >
                                        {item}
                                    </Text>
                                    <Pressable onPress={() => void handleRemoveHistory(item)} hitSlop={8}>
                                        <X size={16} color={theme.textTertiary} />
                                    </Pressable>
                                </Pressable>
                            ))}
                        </View>
                    )}

                    <Text style={[styles.sectionTitle, { color: theme.textPrimary, marginTop: 12 }]}>
                        Browse Categories
                    </Text>
                    <View style={styles.genreGrid}>
                        {GENRE_CARDS.map((card) => (
                            <Pressable
                                key={card.title}
                                style={[styles.genreCard, { backgroundColor: card.color }]}
                                onPress={() => commitSearch(card.query)}
                            >
                                <Text style={styles.genreTitle}>{card.title}</Text>
                            </Pressable>
                        ))}
                    </View>
                </ScrollView>
            ) : loading && filteredResults.length === 0 ? (
                <ActivityIndicator style={styles.loader} color={theme.accent} />
            ) : (
                <FlatList
                    data={filteredResults}
                    keyExtractor={(item) => item.id}
                    keyboardShouldPersistTaps="handled"
                    contentContainerStyle={styles.list}
                    ListHeaderComponent={
                        <>
                            {suggestions.length > 0 && (
                                <View style={styles.suggestionsWrap}>
                                    {suggestions.slice(0, 4).map((s) => (
                                        <Pressable
                                            key={s}
                                            style={[styles.suggestionRow, { borderBottomColor: theme.divider }]}
                                            onPress={() => commitSearch(s)}
                                        >
                                            <SearchIcon size={15} color={theme.textSecondary} />
                                            <Text
                                                style={[styles.suggestionText, { color: theme.textPrimary }]}
                                                numberOfLines={1}
                                            >
                                                {s}
                                            </Text>
                                            <ArrowUpLeft size={15} color={theme.textTertiary} />
                                        </Pressable>
                                    ))}
                                </View>
                            )}
                            {albums.length > 0 && (
                                <View style={styles.albumSection}>
                                    <Text style={[styles.subHeading, { color: theme.textPrimary }]}>Albums</Text>
                                    <ScrollView
                                        horizontal
                                        showsHorizontalScrollIndicator={false}
                                        contentContainerStyle={styles.albumRow}
                                    >
                                        {albums.map((album) => (
                                            <Pressable
                                                key={album.id}
                                                style={styles.albumCard}
                                                onPress={() => openAlbum(album)}
                                            >
                                                {album.image ? (
                                                    <Image
                                                        source={{ uri: album.image }}
                                                        style={[styles.albumArt, { backgroundColor: theme.surface }]}
                                                    />
                                                ) : (
                                                    <View
                                                        style={[
                                                            styles.albumArt,
                                                            styles.albumPlaceholder,
                                                            { backgroundColor: theme.surface },
                                                        ]}
                                                    >
                                                        <Disc3 size={28} color={theme.textSecondary} />
                                                    </View>
                                                )}
                                                <Text
                                                    style={[styles.albumTitle, { color: theme.textPrimary }]}
                                                    numberOfLines={1}
                                                >
                                                    {album.title}
                                                </Text>
                                                <Text
                                                    style={[styles.albumArtist, { color: theme.textSecondary }]}
                                                    numberOfLines={1}
                                                >
                                                    {album.artist}
                                                </Text>
                                            </Pressable>
                                        ))}
                                    </ScrollView>
                                </View>
                            )}
                            {filteredResults.length > 0 && (
                                <Text style={[styles.subHeading, { color: theme.textPrimary }]}>Songs</Text>
                            )}
                        </>
                    }
                    ListEmptyComponent={
                        <Text style={[styles.empty, { color: theme.textSecondary }]}>
                            {searched ? 'No results found.' : 'Find any song. Playback continues with similar music.'}
                        </Text>
                    }
                    renderItem={({ item }) => (
                        <TrackListItem
                            track={item}
                            isActive={currentId === item.id}
                            onPress={(track) => {
                                void addSearchHistory(query.trim()).then(loadHistory);
                                void playTrack(track);
                            }}
                        />
                    )}
                />
            )}
        </SafeAreaView>
    );
};

const styles = StyleSheet.create({
    container: { flex: 1 },
    title: {
        fontSize: 34,
        fontWeight: '800',
        letterSpacing: -0.6,
        paddingHorizontal: 20,
        paddingTop: 12,
    },
    searchBox: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        marginHorizontal: 20,
        marginTop: 12,
        paddingLeft: 12,
        paddingRight: 6,
        height: 44,
        borderRadius: BORDER_RADIUS.md,
    },
    input: { flex: 1, fontSize: 16, paddingVertical: 0 },
    micBtn: {
        width: 34,
        height: 34,
        borderRadius: 17,
        alignItems: 'center',
        justifyContent: 'center',
    },
    voiceBanner: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        marginHorizontal: 20,
        marginTop: 10,
        paddingHorizontal: 14,
        paddingVertical: 10,
        borderRadius: BORDER_RADIUS.md,
    },
    voiceText: { fontSize: 14, fontWeight: '700' },
    voiceError: { fontSize: 13, marginHorizontal: 20, marginTop: 8 },
    langRowWrap: { marginTop: 12 },
    langRow: { paddingHorizontal: 20, gap: 8 },
    langChip: {
        paddingHorizontal: 14,
        paddingVertical: 7,
        borderRadius: BORDER_RADIUS.round,
    },
    langChipText: { fontSize: 13, fontWeight: '700' },
    browseContent: { paddingHorizontal: 20, paddingTop: 14, paddingBottom: 40 },
    historySection: { marginBottom: 16 },
    sectionHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 8,
    },
    sectionTitle: { fontSize: 20, fontWeight: '800', letterSpacing: -0.3 },
    clearText: { fontSize: 15, fontWeight: '700' },
    historyRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        paddingVertical: 11,
        borderBottomWidth: StyleSheet.hairlineWidth,
    },
    historyText: { flex: 1, fontSize: 15, fontWeight: '500' },
    genreGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'space-between',
        gap: 12,
        marginTop: 12,
    },
    genreCard: {
        width: '48%',
        height: 92,
        borderRadius: BORDER_RADIUS.md,
        padding: 14,
        justifyContent: 'flex-end',
    },
    genreTitle: { color: '#FFFFFF', fontSize: 16, fontWeight: '800', letterSpacing: -0.2 },
    list: { paddingHorizontal: 20, paddingTop: SPACING.sm, paddingBottom: 40 },
    suggestionsWrap: { marginBottom: 14 },
    suggestionRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        paddingVertical: 10,
        borderBottomWidth: StyleSheet.hairlineWidth,
    },
    suggestionText: { flex: 1, fontSize: 15 },
    albumSection: { marginBottom: 16 },
    subHeading: { fontSize: 19, fontWeight: '800', marginBottom: 10, marginTop: 4 },
    albumRow: { gap: 12 },
    albumCard: { width: 132 },
    albumArt: { width: 132, height: 132, borderRadius: 10 },
    albumPlaceholder: { alignItems: 'center', justifyContent: 'center' },
    albumTitle: { fontSize: 14, fontWeight: '600', marginTop: 6 },
    albumArtist: { fontSize: 12, marginTop: 2 },
    loader: { marginTop: 48 },
    empty: { fontSize: 15, textAlign: 'center', marginTop: 48, paddingHorizontal: 24 },
});

export default SearchScreen;
