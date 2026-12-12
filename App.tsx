import React, { useEffect } from 'react';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { NavigationContainer, DarkTheme } from '@react-navigation/native';
import { setupPlayer } from './src/services/AudioPlayerService';
import { COLORS } from './src/config/theme';
import AppNavigator from './src/navigation/AppNavigator';
import { usePreferencesStore } from './src/store/preferencesStore';

const App = () => {
    const loadPreferences = usePreferencesStore((s) => s.loadPreferences);

    useEffect(() => {
        setupPlayer();
        loadPreferences();
    }, [loadPreferences]);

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

    return (
        <GestureHandlerRootView style={{ flex: 1 }}>
            <SafeAreaProvider>
                <NavigationContainer theme={theme}>
                    <AppNavigator />
                    <StatusBar style="light" />
                </NavigationContainer>
            </SafeAreaProvider>
        </GestureHandlerRootView>
    );
};

export default App;
