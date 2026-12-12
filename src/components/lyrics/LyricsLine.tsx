import React from 'react';
import { StyleSheet, Text, TouchableOpacity } from 'react-native';
import { COLORS, SPACING } from '../../config/theme';

interface LyricsLineProps {
    text: string;
    isActive: boolean;
    onPress: () => void;
}

const LyricsLine: React.FC<LyricsLineProps> = ({ text, isActive, onPress }) => {
    return (
        <TouchableOpacity
            onPress={onPress}
            activeOpacity={0.7}
            style={styles.container}
        >
            <Text style={[styles.text, isActive && styles.activeText]}>{text}</Text>
        </TouchableOpacity>
    );
};

const styles = StyleSheet.create({
    container: {
        paddingVertical: SPACING.sm,
        paddingHorizontal: SPACING.md,
    },
    text: {
        color: COLORS.textSecondary,
        fontSize: 17,
        fontWeight: '500',
        textAlign: 'center',
        lineHeight: 24,
    },
    activeText: {
        color: COLORS.accent,
        fontSize: 20,
        fontWeight: '700',
    },
});

export default LyricsLine;
