import React, { useEffect, useRef } from 'react';
import { ActivityIndicator, FlatList, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../../hooks/useTheme';

interface Props {
    syncedLines: any[];
    plainLyrics?: string | null;
    activeLineIndex: number;
    loading: boolean;
    onSeekToMs: (ms: number) => void;
}

const lineText = (l: any): string => String(l?.text ?? l?.line ?? l?.words ?? '').trim();

/** Start time of a synced line in ms. Accepts ms fields directly, or seconds in `time`/`start`. */
const lineMs = (l: any): number | null => {
    for (const k of ['timestampMs', 'timeMs', 'startTimeMs', 'startMs', 'ms']) {
        if (typeof l?.[k] === 'number') return l[k];
    }
    for (const k of ['time', 'start', 'timestamp']) {
        if (typeof l?.[k] === 'number') return l[k] <= 1200 ? l[k] * 1000 : l[k];
    }
    return null;
};

/** Large, bold, left-aligned synced lyrics that fill the middle of the player in Lyrics mode. */
const LeftAlignedLyricsView: React.FC<Props> = ({
    syncedLines,
    plainLyrics,
    activeLineIndex,
    loading,
    onSeekToMs,
}) => {
    const theme = useTheme();
    const listRef = useRef<FlatList<any>>(null);

    useEffect(() => {
        if (activeLineIndex < 0 || activeLineIndex >= syncedLines.length) return;
        listRef.current?.scrollToIndex({ index: activeLineIndex, viewPosition: 0.3, animated: true });
    }, [activeLineIndex, syncedLines.length]);

    if (loading) {
        return (
            <View style={styles.center}>
                <ActivityIndicator color={theme.accent} />
            </View>
        );
    }

    if (syncedLines.length > 0) {
        return (
            <FlatList
                ref={listRef}
                data={syncedLines}
                keyExtractor={(_, i) => String(i)}
                showsVerticalScrollIndicator={false}
                contentContainerStyle={styles.listContent}
                onScrollToIndexFailed={(info) =>
                    listRef.current?.scrollToOffset({
                        offset: info.averageItemLength * info.index,
                        animated: true,
                    })
                }
                renderItem={({ item, index }) => {
                    const text = lineText(item);
                    if (!text) return <View style={styles.gap} />;
                    const active = index === activeLineIndex;
                    const past = activeLineIndex >= 0 && index < activeLineIndex;
                    const ms = lineMs(item);
                    return (
                        <Pressable disabled={ms === null} onPress={() => ms !== null && onSeekToMs(ms)}>
                            <Text
                                style={[
                                    styles.line,
                                    {
                                        color: theme.textPrimary,
                                        opacity: active ? 1 : past ? 0.45 : 0.3,
                                    },
                                ]}
                            >
                                {text}
                            </Text>
                        </Pressable>
                    );
                }}
            />
        );
    }

    if (plainLyrics && plainLyrics.trim().length > 0) {
        return (
            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.listContent}>
                <Text style={[styles.plain, { color: theme.textPrimary }]}>{plainLyrics.trim()}</Text>
            </ScrollView>
        );
    }

    return (
        <View style={styles.center}>
            <Text style={[styles.empty, { color: theme.textSecondary }]}>No lyrics available</Text>
        </View>
    );
};

const styles = StyleSheet.create({
    center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
    listContent: { paddingTop: 12, paddingBottom: 140 },
    line: { fontSize: 30, lineHeight: 38, fontWeight: '800', letterSpacing: -0.4, textAlign: 'left', paddingVertical: 9 },
    gap: { height: 18 },
    plain: { fontSize: 24, lineHeight: 33, fontWeight: '800', letterSpacing: -0.3, textAlign: 'left' },
    empty: { fontSize: 17, fontWeight: '600' },
});

export default LeftAlignedLyricsView;
