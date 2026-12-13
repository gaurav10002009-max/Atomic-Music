import React from 'react';
import { Modal, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { BORDER_RADIUS, SPACING } from '../../config/theme';
import { SleepTimerOption } from '../../hooks/useSleepTimer';
import { useTheme } from '../../hooks/useTheme';

interface SleepTimerModalProps {
    visible: boolean;
    activeOption: SleepTimerOption;
    onSelect: (option: SleepTimerOption) => void;
    onClose: () => void;
}

const OPTIONS: { label: string; value: SleepTimerOption }[] = [
    { label: '15 minutes', value: 15 },
    { label: '30 minutes', value: 30 },
    { label: '60 minutes', value: 60 },
    { label: 'End of track', value: 'end_of_track' },
    { label: 'Turn off', value: null },
];

const SleepTimerModal: React.FC<SleepTimerModalProps> = ({ visible, activeOption, onSelect, onClose }) => {
    const theme = useTheme();
    return (
        <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
            <TouchableOpacity style={styles.backdrop} activeOpacity={1} onPress={onClose}>
                <View
                    style={[styles.sheet, { backgroundColor: theme.surface }]}
                    onStartShouldSetResponder={() => true}
                >
                    <Text style={[styles.title, { color: theme.textPrimary }]}>Sleep Timer</Text>
                    {OPTIONS.map((opt) => {
                        const isSelected = activeOption === opt.value && opt.value !== null;
                        return (
                            <TouchableOpacity
                                key={String(opt.value)}
                                style={[styles.option, isSelected && { backgroundColor: theme.accentSoft }]}
                                onPress={() => {
                                    onSelect(opt.value);
                                    onClose();
                                }}
                            >
                                <Text
                                    style={[
                                        styles.optionText,
                                        { color: theme.textPrimary },
                                        isSelected && { color: theme.accent, fontWeight: '700' },
                                        opt.value === null && { color: theme.textSecondary },
                                    ]}
                                >
                                    {opt.label}
                                </Text>
                            </TouchableOpacity>
                        );
                    })}
                </View>
            </TouchableOpacity>
        </Modal>
    );
};

const styles = StyleSheet.create({
    backdrop: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.6)',
        justifyContent: 'flex-end',
    },
    sheet: {
        borderTopLeftRadius: BORDER_RADIUS.xl,
        borderTopRightRadius: BORDER_RADIUS.xl,
        padding: SPACING.lg,
        paddingBottom: SPACING.xl,
    },
    title: {
        fontSize: 18,
        fontWeight: '700',
        marginBottom: SPACING.md,
        textAlign: 'center',
    },
    option: {
        paddingVertical: 14,
        paddingHorizontal: SPACING.md,
        borderRadius: BORDER_RADIUS.md,
    },
    optionText: {
        fontSize: 16,
    },
});

export default SleepTimerModal;
