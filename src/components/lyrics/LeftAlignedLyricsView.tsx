import React, { useEffect, useRef } from 'react';
import { ActivityIndicator, FlatList, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../../hooks/useTheme';
import { tapHaptic } from '../../utils/haptics';

interface Props {
    syncedLines: ReadonlyArray<object>;
    plainLyrics?: string | null;
    activeLineIndex: number;
    loading: boolean;
    onSeekToMs: (ms: number) => void;
}

const readField = (l: object, key: string): unknown => (l as Record<string, unknown>)[key];

const lineText = (l: object): string => {
    for (const k of ['text', 'line', 'words']) {
        const v = readField(l, k);
        if (typeof v === 'string') return v.trim();
    }
    return '';
};

/** Start time of a synced line in ms. Accepts ms fields directly, or seconds in `time`/`start`. */
const lineMs = (l: object): number | null => {
    for (const k of ['timestampMs', 'timeMs', 'startTimeMs', 'startMs', 'ms']) {
        const v = readField(l, k);
        if (typeof v === 'number') return v;
    }
    for (const k of ['time', 'start', 'timestamp']) {
        const v = readField(l, k);
        if (typeof v === 'number') return v <= 1200 ? v * 1000 : v;
    }
    return null;
};

interface LineProps {
    text: string;
    ms: number | null;
    active: boolean;
    color: string;
    onSeekToMs: (ms: number) => void;
}

/** One lyric line. Memoised so a tick only re-renders the lines whose active state actually changed. */
const LyricLine = React.memo(({ text, ms, active, color, onSeekToMs }: LineProps) => (
    <Pressable
        disabled={ms === null}
        onPress={() => {
            if (ms === null) return;
            tapHaptic();
            onSeekToMs(ms); // jumps playback straight to this line's timestamp
        }}
    >
        <Text style={[active ? styles.lineActive : styles.lineInactive, { color, opacity: active ? 1 : 0.35 }]}>
            {text}
        </Text>
    </Pressable>
));

const Separator: React.FC = () => <View style={styles.separator} />;

/** Large, bold, left-aligned synced lyrics that fill the middle of the player in Lyrics mode. */
const LeftAlignedLyricsView: React.FC<Props> = ({
    syncedLines,
    plainLyrics,
    activeLineIndex,
    loading,
    onSeekToMs,
}) => {
    const theme = useTheme();
    const listRef = useRef<FlatList<object>>(null);

    useEffect(() => {
        if (activeLineIndex < 0 || activeLineIndex >= syncedLines.length) return;
        // viewPosition 0.33 keeps the active line in the upper third of the viewport.
        listRef.current?.scrollToIndex({ index: activeLineIndex, viewPosition: 0.33, animated: true });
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
                windowSize={7}
                initialNumToRender={14}
                maxToRenderPerBatch={10}
                removeClippedSubviews
                contentContainerStyle={styles.listContent}
                ItemSeparatorComponent={Separator}
                onScrollToIndexFailed={(info) =>
                    listRef.current?.scrollToOffset({
                        offset: info.averageItemLength * info.index,
                        animated: true,
                    })
                }
                renderItem={({ item, index }) => {
                    const text = lineText(item);
                    if (!text) return <View style={styles.gap} />;
                    return (
                        <LyricLine
                            text={text}
                            ms={lineMs(item)}
                            active={index === activeLineIndex}
                            color={theme.textPrimary}
                            onSeekToMs={onSeekToMs}
                        />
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
    listContent: { paddingHorizontal: 24, paddingTop: 12, paddingBottom: 140 },
    lineActive: { fontSize: 28, lineHeight: 34, fontWeight: '800', textAlign: 'left' },
    lineInactive: { fontSize: 24, lineHeight: 30, fontWeight: '700', textAlign: 'left' },
    separator: { height: 20 },
    gap: { height: 20 },
    plain: { fontSize: 24, lineHeight: 30, fontWeight: '700', textAlign: 'left' },
    empty: { fontSize: 17, fontWeight: '600' },
});

export default LeftAlignedLyricsView;
