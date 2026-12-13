import React from 'react';
import { FlatList, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Music } from 'lucide-react-native';
import { BORDER_RADIUS, COLORS, withAlpha } from '../../config/theme';
import { useTheme } from '../../hooks/useTheme';

export interface ShelfCard {
    key: string;
    title: string;
    subtitle?: string;
    artworkUrl?: string;
    onPress: () => void;
}

const CARD = 164;

const Artwork: React.FC<{ uri?: string; size: number; radius: number }> = ({ uri, size, radius }) =>
    uri ? (
        <Image source={{ uri }} style={{ width: size, height: size, borderRadius: radius, backgroundColor: COLORS.surface }} />
    ) : (
        <View
            style={{
                width: size,
                height: size,
                borderRadius: radius,
                backgroundColor: COLORS.surface,
                alignItems: 'center',
                justifyContent: 'center',
            }}
        >
            <Music size={size / 4} color={COLORS.textTertiary} />
        </View>
    );

export const SectionTitle: React.FC<{ title: string; subtitle?: string }> = ({ title, subtitle }) => (
    <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>{title}</Text>
        {subtitle ? <Text style={styles.sectionSubtitle}>{subtitle}</Text> : null}
    </View>
);

/** Horizontal row of large rounded album-art cards. */
export const Shelf: React.FC<{ title: string; cards: ShelfCard[] }> = ({ title, cards }) => {
    if (cards.length === 0) return null;
    return (
        <View style={styles.section}>
            <SectionTitle title={title} />
            <FlatList
                horizontal
                data={cards}
                keyExtractor={(c) => c.key}
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.shelfContent}
                renderItem={({ item }) => (
                    <Pressable style={styles.card} onPress={item.onPress}>
                        <Artwork uri={item.artworkUrl} size={CARD} radius={BORDER_RADIUS.lg} />
                        <Text style={styles.cardTitle} numberOfLines={1}>
                            {item.title}
                        </Text>
                        {item.subtitle ? (
                            <Text style={styles.cardSubtitle} numberOfLines={1}>
                                {item.subtitle}
                            </Text>
                        ) : null}
                    </Pressable>
                )}
            />
        </View>
    );
};

/** Softly tinted mix cards ("Made For You"). */
export const MixShelf: React.FC<{ title: string; cards: ShelfCard[] }> = ({ title, cards }) => {
    const theme = useTheme();
    if (cards.length === 0) return null;
    return (
        <View style={styles.section}>
            <SectionTitle title={title} />
            <FlatList
                horizontal
                data={cards}
                keyExtractor={(c) => c.key}
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.shelfContent}
                renderItem={({ item }) => (
                    <Pressable style={styles.mixCard} onPress={item.onPress}>
                        {item.artworkUrl ? (
                            <Image source={{ uri: item.artworkUrl }} style={StyleSheet.absoluteFill} />
                        ) : null}
                        <LinearGradient
                            colors={[withAlpha(theme.accent, 0.35), 'rgba(0,0,0,0.30)', 'rgba(0,0,0,0.85)']}
                            style={StyleSheet.absoluteFill}
                        />
                        <View style={styles.mixText}>
                            <Text style={styles.mixTitle} numberOfLines={2}>
                                {item.title}
                            </Text>
                            {item.subtitle ? (
                                <Text style={styles.mixSubtitle} numberOfLines={1}>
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
    sectionHeader: { paddingHorizontal: 20, marginBottom: 12 },
    sectionTitle: { color: COLORS.textPrimary, fontSize: 22, fontWeight: '800' },
    sectionSubtitle: { color: COLORS.textSecondary, fontSize: 13, marginTop: 2 },
    shelfContent: { paddingHorizontal: 20, gap: 14 },
    card: { width: CARD },
    cardTitle: { color: COLORS.textPrimary, fontSize: 15, fontWeight: '600', marginTop: 8 },
    cardSubtitle: { color: COLORS.textSecondary, fontSize: 13, marginTop: 1 },
    mixCard: {
        width: 150,
        height: 150,
        borderRadius: BORDER_RADIUS.lg,
        overflow: 'hidden',
        backgroundColor: COLORS.surface,
        justifyContent: 'flex-end',
    },
    mixText: { padding: 12 },
    mixTitle: { color: '#FFFFFF', fontSize: 18, fontWeight: '800' },
    mixSubtitle: { color: 'rgba(255,255,255,0.75)', fontSize: 12, marginTop: 2 },
});
