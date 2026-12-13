import React from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { useTheme } from '../../hooks/useTheme';

interface LyricsLineProps {
    text: string;
    isActive: boolean;
    onPress: () => void;
}

const LyricsLine: React.FC<LyricsLineProps> = ({ text, isActive, onPress }) => {
    const theme = useTheme();

    return (
        <Pressable onPress={onPress} style={styles.row}>
            <Text
                style={[
                    styles.line,
                    {
                        color: isActive ? theme.textPrimary : theme.textTertiary,
                        fontWeight: isActive ? '800' : '600',
                        fontSize: isActive ? 26 : 21,
                        lineHeight: isActive ? 34 : 29,
                    },
                ]}
            >
                {text}
            </Text>
        </Pressable>
    );
};

const styles = StyleSheet.create({
    row: {
        paddingVertical: 10,
    },
    line: {
        letterSpacing: -0.3,
    },
});

export default LyricsLine;
