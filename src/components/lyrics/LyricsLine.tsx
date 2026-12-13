import React from 'react';
import { StyleSheet, Text, TouchableOpacity } from 'react-native';
import { SPACING } from '../../config/theme';

interface LyricsLineProps {
    text: string;
    isActive: boolean;
    onPress: () => void;
}

const LyricsLine: React.FC<LyricsLineProps> = ({ text, isActive, onPress }) => (
    <TouchableOpacity onPress={onPress} activeOpacity={0.7} style={styles.container}>
        <Text style={[styles.text, isActive && styles.activeText]}>{text}</Text>
    </TouchableOpacity>
);

const styles = StyleSheet.create({
    container: {
        paddingVertical: SPACING.sm,
        paddingHorizontal: SPACING.md,
    },
    text: {
        color: 'rgba(255,255,255,0.38)',
        fontSize: 26,
        fontWeight: '700',
        lineHeight: 34,
    },
    activeText: {
        color: '#FFFFFF',
    },
});

export default LyricsLine;
