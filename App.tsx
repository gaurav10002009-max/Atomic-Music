import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { NavigationContainer, DarkTheme } from '@react-navigation/native';
import ErrorBoundary, { installGlobalErrorHandler } from './src/components/ErrorBoundary';
import PlayerSheet from './src/components/player/PlayerSheet';
import { COLORS } from './src/config/theme';
import { usePlayerSync } from './src/hooks/useAudioPlayer';
import { useTheme } from './src/hooks/useTheme';
import AppNavigator from './src/navigation/AppNavigator';
import { setupPlayer } from './src/services/AudioPlayerService';
import { usePreferencesStore } from './src/store/preferencesStore';
import { withTimeout, settle } from './src/utils/async';

installGlobalErrorHandler();

const bootTask = <T,>(promise: Promise<T>, ms: number, fallback: T): Promise<T> =>
    settle(withTimeout(promise, ms, 'startup task timed out'), fallback);

// Rendered only after the player exists, so the player hooks never run against an unready native module.
const Main = () => {
    const theme = useTheme();
    usePlayerSync();

    const navTheme = useMemo(
        () => ({
            ...DarkTheme,
            colors: {
                ...DarkTheme.colors,
                primary: theme.accent,
                background: COLORS.background,
                card: COLORS.surface,
                text: COLORS.textPrimary,
                border: COLORS.divider,
                notification: theme.accent,
            },
        }),
        [theme.accent]
    );

    return (
        <>
            <NavigationContainer theme={navTheme}>
                <AppNavigator />
                <StatusBar style="light" />
            </NavigationContainer>
            <PlayerSheet />
        </>
    );
};

const AppContent = () => {
    const loadPreferences = usePreferencesStore((s) => s.loadPreferences);
    const [ready, setReady] = useState(false);

    useEffect(() => {
        let cancelled = false;
        const boot = async () => {
            // Both tasks are individually safe; never let startup block the UI forever.
            await bootTask(setupPlayer(), 10000, false);
            await bootTask(loadPreferences(), 10000, undefined);
            if (!cancelled) setReady(true);
        };
        void boot();
        return () => {
            cancelled = true;
        };
    }, [loadPreferences]);

    if (!ready) {
        return (
            <View
                style={{
                    flex: 1,
                    backgroundColor: COLORS.background,
                    alignItems: 'center',
                    justifyContent: 'center',
                }}
            >
                <ActivityIndicator size="large" color={COLORS.textSecondary} />
            </View>
        );
    }

    return <Main />;
};

const App = () => (
    <ErrorBoundary>
        <GestureHandlerRootView style={{ flex: 1, backgroundColor: COLORS.background }}>
            <SafeAreaProvider>
                <AppContent />
            </SafeAreaProvider>
        </GestureHandlerRootView>
    </ErrorBoundary>
);

export default App;
