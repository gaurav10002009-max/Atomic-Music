import React from 'react';
import { Modal, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { BORDER_RADIUS, COLORS, SPACING } from '../../config/theme';
import { SleepTimerOption } from '../../hooks/useSleepTimer';

interface SleepTimerModalProps {
    visible: boolean;
    activeOption: SleepTimerOption;
    onSelect: (option: SleepTimerOption) => void;
    onClose: () => void;
}

const OPTIONS: { label: string; value: SleepTimerOption }[] = [
    { label: '15 Minutes', value: 15 },
    { label: '30 Minutes', value: 30 },
    { label: '60 Minutes', value: 60 },
    { label: 'End of Track', value: 'end_of_track' },
    { label: 'Turn Off', value: null },
];

const SleepTimerModal: React.FC<SleepTimerModalProps> = ({
    visible,
    activeOption,
    onSelect,
    onClose,
}) => {
    return (
        <Modal
            visible={visible}
            transparent
            animationType="fade"
            onRequestClose={onClose}
        >
            <TouchableOpacity
                style={styles.backdrop}
                activeOpacity={1}
                onPress={onClose}
            >
                <View style={styles.sheet}>
                    <Text style={styles.title}>Sleep Timer</Text>
                    {OPTIONS.map((opt) => {
                        const isSelected = activeOption === opt.value && opt.value !== null;
                        return (
                            <TouchableOpacity
                                key={String(opt.value)}
                                style={[styles.option, isSelected && styles.selectedOption]}
                                onPress={() => {
                                    onSelect(opt.value);
                                    onClose();
                                }}
                            >
                                <Text
                                    style={[
                                        styles.optionText,
                                        isSelected && styles.selectedText,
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
        backgroundColor: 'rgba(0,0,0,0.75)',
        justifyContent: 'flex-end',
    },
    sheet: {
        backgroundColor: COLORS.surface,
        borderTopLeftRadius: BORDER_RADIUS.xl,
        borderTopRightRadius: BORDER_RADIUS.xl,
        borderTopWidth: 1,
        borderColor: COLORS.primary,
        padding: SPACING.lg,
    },
    title: {
        color: COLORS.primary,
        fontSize: 18,
        fontWeight: '700',
        marginBottom: SPACING.md,
        textAlign: 'center',
    },
    option: {
        paddingVertical: SPACING.md,
        paddingHorizontal: SPACING.md,
        borderRadius: BORDER_RADIUS.md,
        marginBottom: SPACING.xs,
    },
    selectedOption: {
        backgroundColor: COLORS.transparentGold,
    },
    optionText: {
        color: COLORS.textPrimary,
        fontSize: 16,
        textAlign: 'center',
    },
    selectedText: {
        color: COLORS.accent,
        fontWeight: '700',
    },
});

export default SleepTimerModal;
