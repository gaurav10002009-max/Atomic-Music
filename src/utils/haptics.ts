import { Vibration } from 'react-native';

/**
 * Light tap feedback. Uses Vibration so the app builds without extra native deps.
 * If `expo-haptics` is installed, swap the body for:
 *   import * as Haptics from 'expo-haptics';
 *   void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
 */
export const tapHaptic = (): void => {
    try {
        Vibration.vibrate(10);
    } catch {
        /* haptics are best-effort */
    }
};
