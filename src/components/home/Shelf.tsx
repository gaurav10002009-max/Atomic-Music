import React from 'react';
import { FlatList, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { Music } from 'lucide-react-native';
import { BORDER_RADIUS } from '../../config/theme';
import { useTheme } from '../../hooks/useTheme';

export interface ShelfCard {
    key: string;
    title: string;
    subtitle?: string;
    eyebrow?: string;
    artworkUrl?: string;
    onPress: () => void;
}

export const EditorialShelf: React.FC<{ title: string; cards: ShelfCard[] }> = ({ title, cards }) => {
    const theme = useTheme();
    if (cards.length === 0) return null;

    return (
        <View style={styles.section}>
            <Text style={[styles.sectionTitle, { color: theme.textPrimary }]}>{title}</Text>
            <FlatList
                horizontal
                data={cards}
                keyExtractor={(item) => item.key}
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.row}
                renderItem={({ item }) => (
                    <Pressable
                        onPress={item.onPress}
                        style={[
                            styles.editorialCard,
                            { backgroundColor: theme.surface, borderColor: theme.divider },
                        ]}
                    >
                        {item.eyebrow ? (
                            <Text style={[styles.eyebrow, { color: theme.textSecondary }]} numberOfLines={1}>
                                {item.eyebrow}
                            </Text>
                        ) : null}
                        <Text style={[styles.editorialTitle, { color: theme.textPrimary }]} numberOfLines={1}>
                            {item.title}
                        </Text>
                        {item.subtitle ? (
                            <Text style={[styles.editorialSub, { color: theme.textSecondary }]} numberOfLines={1}>
                                {item.subtitle}
                            </Text>
                        ) : null}
                        {item.artworkUrl ? (
                            <Image
                                source={{ uri: item.artworkUrl }}
                                style={[styles.editorialArt, { backgroundColor: theme.surfaceElevated }]}
                            />
                        ) : (
                            <View
                                style={[
                                    styles.editorialArt,
                                    styles.placeholder,
                                    { backgroundColor: theme.surfaceElevated },
                                ]}
                            >
                                <Music size={40} color={theme.textSecondary} />
                            </View>
                        )}
                    </Pressable>
                )}
            />
        </View>
    );
};

export const Shelf: React.FC<{ title: string; cards: ShelfCard[] }> = ({ title, cards }) => {
    const theme = useTheme();
    if (cards.length === 0) return null;

    return (
        <View style={styles.section}>
            <Text style={[styles.sectionTitle, { color: theme.textPrimary }]}>{title}</Text>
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
            <Text style={[styles.sectionTitle, { color: theme.textPrimary }]}>{title}</Text>
            <FlatList
                horizontal
                data={cards}
                keyExtractor={(item) => item.key}
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.row}
                renderItem={({ item }) => (
                    <Pressable
                        onPress={item.onPress}
                        style={[styles.mixCard, { backgroundColor: theme.surface }]}
                    >
                        {item.artworkUrl ? (
                            <Image
                                source={{ uri: item.artworkUrl }}
                                style={[styles.mixArt, { backgroundColor: theme.surfaceElevated }]}
                            />
                        ) : (
                            <View
                                style={[
                                    styles.mixArt,
                                    styles.placeholder,
                                    { backgroundColor: theme.surfaceElevated },
                                ]}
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
    section: { marginTop: 26 },
    sectionTitle: {
        fontSize: 22,
        fontWeight: '800',
        letterSpacing: -0.3,
        paddingHorizontal: 20,
        marginBottom: 12,
    },
    row: { paddingHorizontal: 20, gap: 14 },
    editorialCard: {
        width: 236,
        borderRadius: BORDER_RADIUS.lg,
        padding: 12,
        borderWidth: StyleSheet.hairlineWidth,
    },
    eyebrow: { fontSize: 11, fontWeight: '700', letterSpacing: 0.6, textTransform: 'uppercase' },
    editorialTitle: { fontSize: 17, fontWeight: '700', marginTop: 3 },
    editorialSub: { fontSize: 14, marginTop: 1, marginBottom: 10 },
    editorialArt: { width: '100%', height: 212, borderRadius: BORDER_RADIUS.md },
    card: { width: 150 },
    art: { width: 150, height: 150, borderRadius: 10 },
    placeholder: { alignItems: 'center', justifyContent: 'center' },
    cardTitle: { fontSize: 14, fontWeight: '600', marginTop: 7 },
    cardSub: { fontSize: 13, marginTop: 2 },
    mixCard: { width: 168, borderRadius: BORDER_RADIUS.md, overflow: 'hidden' },
    mixArt: { width: 168, height: 168 },
    mixMeta: { padding: 10 },
});
