import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Search as SearchIcon, X } from 'lucide-react-native';
import TrackListItem from '../components/track/TrackListItem';
import { BORDER_RADIUS, COLORS, SPACING } from '../config/theme';
import { providerRegistry } from '../providers/ProviderRegistry';
import { UnifiedTrack } from '../providers/types';
import { playTrack } from '../services/AudioPlayerService';
import { prefetchStreams } from '../services/StreamResolver';
import { usePlayerStore } from '../store/playerStore';

const SearchScreen = () => {
    const currentId = usePlayerStore((s) => s.currentTrack?.id);
    const [query, setQuery] = useState('');
    const [results, setResults] = useState<UnifiedTrack[]>([]);
    const [loading, setLoading] = useState(false);
    const [searched, setSearched] = useState(false);
    const requestId = useRef(0);

    useEffect(() => {
        const trimmed = query.trim();
        if (trimmed.length < 2) {
            requestId.current++;
            setResults([]);
            setSearched(false);
            setLoading(false);
            return;
        }
        const id = ++requestId.current;
        setLoading(true);
        const timer = setTimeout(async () => {
            try {
                const found = await providerRegistry.search(trimmed);
                if (id !== requestId.current) return;
                setResults(found);
                setSearched(true);
                prefetchStreams(found.slice(0, 3)); // tapping a top result starts instantly
            } catch (error) {
                console.warn('Search failed:', error);
                if (id === requestId.current) setResults([]);
            } finally {
                if (id === requestId.current) setLoading(false);
            }
        }, 350);
        return () => clearTimeout(timer);
    }, [query]);

    return (
        <SafeAreaView style={styles.container} edges={['top']}>
            <Text style={styles.title}>Search</Text>
            <View style={styles.searchBox}>
                <SearchIcon size={18} color={COLORS.textSecondary} />
                <TextInput
                    style={styles.input}
                    placeholder="Songs, artists, albums"
                    placeholderTextColor={COLORS.textSecondary}
                    value={query}
                    onChangeText={setQuery}
                    autoCorrect={false}
                    returnKeyType="search"
                    selectionColor={COLORS.textPrimary}
                />
                {query.length > 0 && (
                    <X size={18} color={COLORS.textSecondary} onPress={() => setQuery('')} />
                )}
            </View>

            {loading && results.length === 0 ? (
                <ActivityIndicator style={styles.loader} color={COLORS.textSecondary} />
            ) : (
                <FlatList
                    data={results}
                    keyExtractor={(item) => item.id}
                    keyboardShouldPersistTaps="handled"
                    contentContainerStyle={styles.list}
                    ListEmptyComponent={
                        <Text style={styles.empty}>
                            {searched ? 'No results found.' : 'Find any song. Playback continues with similar music.'}
                        </Text>
                    }
                    renderItem={({ item }) => (
                        <TrackListItem
                            track={item}
                            isActive={currentId === item.id}
                            onPress={(track) => void playTrack(track)}
                        />
                    )}
                />
            )}
        </SafeAreaView>
    );
};

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: COLORS.background },
    title: {
        color: COLORS.textPrimary,
        fontSize: 34,
        fontWeight: '800',
        letterSpacing: -0.5,
        paddingHorizontal: 20,
        paddingTop: 12,
    },
    searchBox: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        marginHorizontal: 20,
        marginTop: 12,
        paddingHorizontal: 12,
        height: 44,
        borderRadius: BORDER_RADIUS.md,
        backgroundColor: COLORS.surface,
    },
    input: { flex: 1, color: COLORS.textPrimary, fontSize: 16, paddingVertical: 0 },
    list: { paddingHorizontal: 20, paddingTop: SPACING.md, paddingBottom: 32 },
    loader: { marginTop: 48 },
    empty: { color: COLORS.textSecondary, fontSize: 15, textAlign: 'center', marginTop: 48, paddingHorizontal: 24 },
});

export default SearchScreen;
