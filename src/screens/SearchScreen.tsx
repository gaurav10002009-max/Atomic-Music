import React, { useState } from 'react';
import {
    ActivityIndicator,
    FlatList,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Search as SearchIcon } from 'lucide-react-native';
import MiniPlayer from '../components/player/MiniPlayer';
import TrackListItem from '../components/track/TrackListItem';
import { BORDER_RADIUS, COLORS, SPACING } from '../config/theme';
import { useAudioPlayer } from '../hooks/useAudioPlayer';
import { providerRegistry } from '../providers/ProviderRegistry';
import { LanguageCode, UnifiedTrack } from '../providers/types';

const LANGUAGE_CHIPS: { label: string; value: LanguageCode }[] = [
    { label: 'All', value: 'all' },
    { label: 'Hindi', value: 'hindi' },
    { label: 'Haryanvi', value: 'haryanvi' },
    { label: 'Punjabi', value: 'punjabi' },
    { label: 'English', value: 'english' },
    { label: 'Instrumental', value: 'instrumental' },
];

const SearchScreen = () => {
    const { currentTrack, playTrack } = useAudioPlayer();
    const [query, setQuery] = useState('');
    const [selectedLanguage, setSelectedLanguage] = useState<LanguageCode>('all');
    const [results, setResults] = useState<UnifiedTrack[]>([]);
    const [loading, setLoading] = useState(false);

    const handleSearch = async (searchText = query, lang = selectedLanguage) => {
        const trimmed = searchText.trim();
        if (!trimmed) {
            setResults([]);
            return;
        }
        setLoading(true);
        try {
            const tracks = await providerRegistry.searchAll(trimmed, lang);
            setResults(tracks);
        } catch (error) {
            console.warn('Search failed:', error);
        } finally {
            setLoading(false);
        }
    };

    const handleLanguageSelect = (lang: LanguageCode) => {
        setSelectedLanguage(lang);
        if (query.trim()) {
            handleSearch(query, lang);
        }
    };

    return (
        <SafeAreaView style={styles.container} edges={['top']}>
            <View style={styles.searchBarWrapper}>
                <View style={styles.searchBar}>
                    <SearchIcon size={18} color={COLORS.primary} />
                    <TextInput
                        style={styles.input}
                        placeholder="Search songs, artists, हिंदी..."
                        placeholderTextColor={COLORS.textSecondary}
                        value={query}
                        onChangeText={setQuery}
                        onSubmitEditing={() => handleSearch()}
                        returnKeyType="search"
                    />
                </View>

                <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.chipsRow}
                >
                    {LANGUAGE_CHIPS.map((chip) => {
                        const active = selectedLanguage === chip.value;
                        return (
                            <TouchableOpacity
                                key={chip.value}
                                style={[styles.chip, active && styles.activeChip]}
                                onPress={() => handleLanguageSelect(chip.value)}
                            >
                                <Text style={[styles.chipText, active && styles.activeChipText]}>
                                    {chip.label}
                                </Text>
                            </TouchableOpacity>
                        );
                    })}
                </ScrollView>
            </View>

            {loading ? (
                <View style={styles.center}>
                    <ActivityIndicator size="large" color={COLORS.primary} />
                </View>
            ) : (
                <FlatList
                    data={results}
                    keyExtractor={(item) => item.id}
                    contentContainerStyle={styles.listContent}
                    ListEmptyComponent={
                        <View style={styles.centerEmpty}>
                            <Text style={styles.emptyText}>
                                {query.trim()
                                    ? 'No matching tracks found.'
                                    : 'Search across Audius, Local Device, and Regional catalogs.'}
                            </Text>
                        </View>
                    }
                    renderItem={({ item }) => (
                        <TrackListItem
                            track={item}
                            isActive={currentTrack?.id === item.id}
                            onPress={(track) => playTrack(track, results)}
                        />
                    )}
                />
            )}

            <MiniPlayer />
        </SafeAreaView>
    );
};

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: COLORS.background,
    },
    searchBarWrapper: {
        paddingHorizontal: SPACING.md,
        paddingTop: SPACING.sm,
        paddingBottom: SPACING.sm,
        borderBottomWidth: 1,
        borderBottomColor: COLORS.divider,
    },
    searchBar: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: COLORS.surface,
        borderRadius: BORDER_RADIUS.md,
        borderWidth: 1,
        borderColor: COLORS.divider,
        paddingHorizontal: SPACING.md,
        height: 46,
    },
    input: {
        flex: 1,
        color: COLORS.textPrimary,
        fontSize: 15,
        marginLeft: SPACING.sm,
    },
    chipsRow: {
        paddingTop: SPACING.sm,
        gap: SPACING.sm,
    },
    chip: {
        paddingHorizontal: SPACING.md,
        paddingVertical: 6,
        borderRadius: BORDER_RADIUS.round,
        backgroundColor: COLORS.surface,
        borderWidth: 1,
        borderColor: COLORS.divider,
        marginRight: SPACING.xs,
    },
    activeChip: {
        backgroundColor: COLORS.transparentGold,
        borderColor: COLORS.primary,
    },
    chipText: {
        color: COLORS.textSecondary,
        fontSize: 13,
        fontWeight: '600',
    },
    activeChipText: {
        color: COLORS.accent,
    },
    center: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
    },
    listContent: {
        padding: SPACING.md,
        paddingBottom: SPACING.xl,
    },
    centerEmpty: {
        paddingTop: SPACING.xl * 2,
        alignItems: 'center',
    },
    emptyText: {
        color: COLORS.textSecondary,
        fontSize: 14,
        textAlign: 'center',
    },
});

export default SearchScreen;
