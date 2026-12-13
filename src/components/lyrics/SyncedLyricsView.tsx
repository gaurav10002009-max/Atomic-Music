import React, { useEffect, useRef } from 'react';
import {
    ActivityIndicator,
    FlatList,
    ScrollView,
    StyleSheet,
    Text,
    View,
} from 'react-native';
import { SyncedLyricLine } from '../../api/lrclib';
import { SPACING } from '../../config/theme';
import { useTheme } from '../../hooks/useTheme';
import LyricsLine from './LyricsLine';

interface SyncedLyricsViewProps {
    syncedLines: SyncedLyricLine[];
    plainLyrics: string | null;
    activeLineIndex: number;
    loading: boolean;
    onSeekToMs: (timestampMs: number) => void;
}

const SyncedLyricsView: React.FC<SyncedLyricsViewProps> = ({
    syncedLines,
    plainLyrics,
    activeLineIndex,
    loading,
    onSeekToMs,
}) => {
    const theme = useTheme();
    const listRef = useRef<FlatList<SyncedLyricLine>>(null);

    useEffect(() => {
        if (activeLineIndex >= 0 && syncedLines.length > 0) {
            listRef.current?.scrollToIndex({
                index: activeLineIndex,
                animated: true,
                viewPosition: 0.4,
            });
        }
    }, [activeLineIndex, syncedLines.length]);

    if (loading) {
        return (
            <View style={styles.center}>
                <ActivityIndicator size="large" color={theme.accent} />
                <Text style={[styles.statusText, { color: theme.textSecondary }]}>
                    Fetching lyrics...
                </Text>
            </View>
        );
    }

    if (syncedLines.length > 0) {
        return (
            <FlatList
                ref={listRef}
                data={syncedLines}
                keyExtractor={(item, idx) => `${item.timestampMs}-${idx}`}
                contentContainerStyle={styles.listContent}
                showsVerticalScrollIndicator={false}
                onScrollToIndexFailed={() => {}}
                renderItem={({ item, index }) => (
                    <LyricsLine
                        text={item.text}
                        isActive={index === activeLineIndex}
                        onPress={() => onSeekToMs(item.timestampMs)}
                    />
                )}
            />
        );
    }

    if (plainLyrics) {
        return (
            <ScrollView
                contentContainerStyle={styles.listContent}
                showsVerticalScrollIndicator={false}
            >
                <Text style={[styles.plainText, { color: theme.textPrimary }]}>{plainLyrics}</Text>
            </ScrollView>
        );
    }

    return (
        <View style={styles.center}>
            <Text style={[styles.statusText, { color: theme.textSecondary }]}>
                No lyrics found for this track.
            </Text>
        </View>
    );
};

const styles = StyleSheet.create({
    center: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        padding: SPACING.lg,
    },
    statusText: {
        fontSize: 14,
        marginTop: SPACING.sm,
        textAlign: 'center',
    },
    listContent: {
        paddingVertical: SPACING.xl,
        paddingHorizontal: SPACING.md,
    },
    plainText: {
        fontSize: 20,
        fontWeight: '600',
        lineHeight: 30,
    },
});

export default SyncedLyricsView;
