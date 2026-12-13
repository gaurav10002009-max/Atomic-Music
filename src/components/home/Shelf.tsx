import React from 'react';
import { FlatList, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { ChevronRight, Music } from 'lucide-react-native';
import { BORDER_RADIUS } from '../../config/theme';
import { useTheme } from '../../hooks/useTheme';

export interface ShelfCard {
    key: string;
    title: string;
    subtitle?: string;
    eyebrow?: string;
    artworkUrl?: string;
    gradient?: [string, string];
    onPress: () => void;
}

const TALL_W = 240;
const TALL_H = 320;
const GAP = 14;
const DEFAULT_GRADIENT: [string, string] = ['#FF375F', '#5E2BFF'];

/** Apple Music style section title: bold text + chevron, tappable when `onPress` is given. */
export const SectionHeader: React.FC<{ title: string; onPress?: () => void }> = ({ title, onPress }) => {
    const theme = useTheme();
    return (
        <Pressable onPress={onPress} disabled={!onPress} style={styles.header} hitSlop={6}>
            <Text style={[styles.sectionTitle, { color: theme.textPrimary }]} numberOfLines={1}>
                {title}
            </Text>
            <ChevronRight size={22} color={theme.textSecondary} strokeWidth={2.6} />
        </Pressable>
    );
};

/** Tall full-bleed "Top Picks for You" cards (240x320) with bold white overlay text. */
export const EditorialShelf: React.FC<{ title: string; cards: ShelfCard[]; onPressTitle?: () => void }> = ({
    title,
    cards,
    onPressTitle,
}) => {
    const theme = useTheme();
    if (cards.length === 0) return null;

    return (
        <View style={styles.section}>
            <SectionHeader title={title} onPress={onPressTitle} />
            <FlatList
                horizontal
                data={cards}
                keyExtractor={(item) => item.key}
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.row}
                snapToInterval={TALL_W + GAP}
                decelerationRate="fast"
                renderItem={({ item }) => (
                    <Pressable
                        onPress={item.onPress}
                        style={[styles.tallCard, { backgroundColor: theme.surface }]}
                    >
                        {item.artworkUrl ? (
                            <Image source={{ uri: item.artworkUrl }} style={StyleSheet.absoluteFill} resizeMode="cover" />
                        ) : (
                            <LinearGradient
                                colors={item.gradient ?? DEFAULT_GRADIENT}
                                start={{ x: 0, y: 0 }}
                                end={{ x: 1, y: 1 }}
                                style={StyleSheet.absoluteFill}
                            />
                        )}
                        {/* Solid colour scrim (not blur) so white text stays readable on any artwork. */}
                        <LinearGradient
                            pointerEvents="none"
                            colors={['rgba(0,0,0,0.50)', 'rgba(0,0,0,0)', 'rgba(0,0,0,0.82)']}
                            locations={[0, 0.42, 1]}
                            style={StyleSheet.absoluteFill}
                        />
                        {item.eyebrow ? (
                            <Text style={styles.tallEyebrow} numberOfLines={1}>
                                {item.eyebrow}
                            </Text>
                        ) : null}
                        <View style={styles.tallBottom}>
                            <Text style={styles.tallTitle} numberOfLines={2}>
                                {item.title}
                            </Text>
                            {item.subtitle ? (
                                <Text style={styles.tallSub} numberOfLines={1}>
                                    {item.subtitle}
                                </Text>
                            ) : null}
                        </View>
                    </Pressable>
                )}
            />
        </View>
    );
};

/** Square-artwork row: crisp rounded squares with title and subtitle underneath. */
export const Shelf: React.FC<{ title: string; cards: ShelfCard[]; onPressTitle?: () => void }> = ({
    title,
    cards,
    onPressTitle,
}) => {
    const theme = useTheme();
    if (cards.length === 0) return null;

    return (
        <View style={styles.section}>
            <SectionHeader title={title} onPress={onPressTitle} />
            <FlatList
                horizontal
                data={cards}
                keyExtractor={(item) => item.key}
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.row}
                renderItem={({ item }) => (
                    <Pressable onPress={item.onPress} style={styles.card}>
                        {item.artworkUrl ? (
                            <Image
                                source={{ uri: item.artworkUrl }}
                                style={[styles.art, { backgroundColor: theme.surface }]}
                            />
                        ) : (
                            <View style={[styles.art, styles.placeholder, { backgroundColor: theme.surface }]}>
                                <Music size={34} color={theme.textSecondary} />
                            </View>
                        )}
                        <Text style={[styles.cardTitle, { color: theme.textPrimary }]} numberOfLines={1}>
                            {item.title}
                        </Text>
                        {item.subtitle ? (
                            <Text style={[styles.cardSub, { color: theme.textSecondary }]} numberOfLines={1}>
                                {item.subtitle}
                            </Text>
                        ) : null}
                    </Pressable>
                )}
            />
        </View>
    );
};

export const MixShelf: React.FC<{ title: string; cards: ShelfCard[] }> = ({ title, cards }) => {
    const theme = useTheme();
    if (cards.length === 0) return null;

    return (
        <View style={styles.section}>
            <SectionHeader title={title} />
            <FlatList
                horizontal
                data={cards}
                keyExtractor={(item) => item.key}
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.row}
                renderItem={({ item }) => (
                    <Pressable onPress={item.onPress} style={[styles.mixCard, { backgroundColor: theme.surface }]}>
                        {item.artworkUrl ? (
                            <Image
                                source={{ uri: item.artworkUrl }}
                                style={[styles.mixArt, { backgroundColor: theme.surfaceElevated }]}
                            />
                        ) : (
                            <View
                                style={[styles.mixArt, styles.placeholder, { backgroundColor: theme.surfaceElevated }]}
                            >
                                <Music size={36} color={theme.accent} />
                            </View>
                        )}
                        <View style={styles.mixMeta}>
                            <Text style={[styles.cardTitle, { color: theme.textPrimary }]} numberOfLines={1}>
                                {item.title}
                            </Text>
                            {item.subtitle ? (
                                <Text style={[styles.cardSub, { color: theme.textSecondary }]} numberOfLines={2}>
                                    {item.subtitle}
                                </Text>
                            ) : null}
                        </View>
                    </Pressable>
                )}
            />
        </View>
    );
};

const styles = StyleSheet.create({
    section: { marginTop: 28 },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 20,
        marginBottom: 12,
        gap: 2,
    },
    sectionTitle: { fontSize: 22, fontWeight: '800', letterSpacing: -0.3, flexShrink: 1 },
    row: { paddingHorizontal: 20, gap: GAP },
    tallCard: {
        width: TALL_W,
        height: TALL_H,
        borderRadius: 14,
        overflow: 'hidden',
        justifyContent: 'space-between',
        padding: 16,
    },
    tallEyebrow: {
        color: 'rgba(255,255,255,0.85)',
        fontSize: 12,
        fontWeight: '800',
        letterSpacing: 0.8,
        textTransform: 'uppercase',
    },
    tallBottom: { gap: 3 },
    tallTitle: { color: '#FFFFFF', fontSize: 28, fontWeight: '900', letterSpacing: -0.6, lineHeight: 32 },
    tallSub: { color: 'rgba(255,255,255,0.8)', fontSize: 14, fontWeight: '600' },
    card: { width: 150 },
    art: { width: 150, height: 150, borderRadius: 12 },
    placeholder: { alignItems: 'center', justifyContent: 'center' },
    cardTitle: { fontSize: 14, fontWeight: '600', marginTop: 8 },
    cardSub: { fontSize: 13, marginTop: 2 },
    mixCard: { width: 168, borderRadius: BORDER_RADIUS.md, overflow: 'hidden' },
    mixArt: { width: 168, height: 168 },
    mixMeta: { padding: 10 },
});
