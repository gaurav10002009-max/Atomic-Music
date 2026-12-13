// MUST be the first import (gesture-handler requirement).
import 'react-native-gesture-handler';
import React from 'react';
import { ScrollView, Text, View } from 'react-native';
import { registerRootComponent } from 'expo';

// Fallback shown if a module throws while being imported (before React mounts).
const makeFatalScreen = (error) => {
    const message = String((error && (error.stack || error.message)) || error);
    const FatalScreen = () => (
        <View style={{ flex: 1, backgroundColor: '#000000', paddingTop: 48, paddingHorizontal: 16 }}>
            <Text style={{ color: '#FFFFFF', fontSize: 18, fontWeight: '700', marginBottom: 12 }}>
                Atomic Music failed to start
            </Text>
            <ScrollView>
                <Text selectable style={{ color: '#FFFFFF', fontSize: 12 }}>
                    {message}
                </Text>
            </ScrollView>
        </View>
    );
    return FatalScreen;
};

// Register the headless playback service (notification / lock-screen controls + autoplay).
// This must run at module load, before any UI, and its failure must be loud.
try {
    const trackPlayerModule = require('react-native-track-player');
    const TrackPlayer = trackPlayerModule.default ?? trackPlayerModule;
    const { playbackService } = require('./src/services/playbackService');
    TrackPlayer.registerPlaybackService(() => playbackService);
} catch (error) {
    console.error('[atomic-playback] FAILED to register playback service:', error);
}

let Root;
try {
    Root = require('./App').default;
} catch (error) {
    console.error('Failed to load App:', error);
    Root = makeFatalScreen(error);
}

registerRootComponent(Root);
