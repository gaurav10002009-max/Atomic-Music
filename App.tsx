import React, { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { NavigationContainer, DarkTheme } from '@react-navigation/native';
import ErrorBoundary, { installGlobalErrorHandler } from './src/components/ErrorBoundary';
import { setupPlayer } from './src/services/AudioPlayerService';
import { COLORS } from './src/config/theme';
import AppNavigator from './src/navigation/AppNavigator';
import { usePreferencesStore } from './src/store/preferencesStore';

installGlobalErrorHandler();

const withTimeout = <T,>(promise: Promise<T>, ms: number, fallback: T): Promise<T> =>
    new Promise<T>((resolve) => {
        const timer = setTimeout(() => resolve(fallback), ms);
        promise
            .then((value) => {
                clearTimeout(timer);
                resolve(value);
            })
            .catch((error) => {
                console.warn('Startup task failed:', error);
                clearTimeout(timer);
                resolve(fallback);
            });
    });

const theme = {
    ...DarkTheme,
    colors: {
        ...DarkTheme.colors,
        primary: COLORS.primary,
        background: COLORS.background,
        card: COLORS.surface,
        text: COLORS.textPrimary,
        border: COLORS.divider,
        notification: COLORS.accent,
    },
};

const AppContent = () => {
    const loadPreferences = usePreferencesStore((s) => s.loadPreferences);
    const [ready, setReady] = useState(false);

    useEffect(() => {
        let cancelled = false;

        const boot = async () => {
            // Both calls are individually safe; never let startup block the UI forever.
            await withTimeout(setupPlayer(), 10000, false);
            await withTimeout(loadPreferences(), 10000, undefined);
            if (!cancelled) {
                setReady(true);
            }
        };

        boot();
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
                <ActivityIndicator size="large" color={COLORS.primary} />
            </View>
        );
    }

    return (
        <NavigationContainer theme={theme}>
            <AppNavigator />
            <StatusBar style="light" />
        </NavigationContainer>
    );
};

const App = () => {
    return (
        <ErrorBoundary>
            <GestureHandlerRootView style={{ flex: 1, backgroundColor: COLORS.background }}>
                <SafeAreaProvider>
                    <AppContent />
                </SafeAreaProvider>
            </GestureHandlerRootView>
        </ErrorBoundary>
    );
};

export default App;
