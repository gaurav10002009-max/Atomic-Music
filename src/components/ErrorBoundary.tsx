import React from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';

type Listener = (error: Error) => void;

const listeners = new Set<Listener>();
let pendingFatal: Error | null = null;

const toError = (value: unknown): Error =>
    value instanceof Error ? value : new Error(String(value));

export const reportFatalError = (value: unknown) => {
    const error = toError(value);
    if (listeners.size === 0) {
        pendingFatal = error;
        return;
    }
    listeners.forEach((listener) => listener(error));
};

// Catches fatal JS errors that happen outside React rendering
// (event handlers, timers, promises) and routes them to the boundary.
export const installGlobalErrorHandler = () => {
    const errorUtils = (globalThis as any).ErrorUtils;
    if (!errorUtils || typeof errorUtils.setGlobalHandler !== 'function') {
        return;
    }
    errorUtils.setGlobalHandler((error: unknown, isFatal?: boolean) => {
        console.error('Global JS error (fatal=' + String(isFatal) + '):', error);
        if (isFatal) {
            reportFatalError(error);
        }
    });
};

interface Props {
    children: React.ReactNode;
}

interface State {
    error: Error | null;
    componentStack: string;
}

export default class ErrorBoundary extends React.Component<Props, State> {
    state: State = { error: null, componentStack: '' };

    static getDerivedStateFromError(error: Error): Partial<State> {
        return { error };
    }

    componentDidMount() {
        listeners.add(this.handleExternalError);
        if (pendingFatal) {
            const error = pendingFatal;
            pendingFatal = null;
            this.setState({ error });
        }
    }

    componentWillUnmount() {
        listeners.delete(this.handleExternalError);
    }

    componentDidCatch(error: Error, info: React.ErrorInfo) {
        console.error('ErrorBoundary caught:', error, info?.componentStack);
        this.setState({ componentStack: info?.componentStack ?? '' });
    }

    private handleExternalError = (error: Error) => {
        this.setState({ error });
    };

    private reset = () => {
        this.setState({ error: null, componentStack: '' });
    };

    render() {
        const { error, componentStack } = this.state;
        if (!error) {
            return this.props.children;
        }

        return (
            <View style={styles.container}>
                <Text style={styles.heading}>Atomic Music crashed</Text>
                <ScrollView style={styles.scroll}>
                    <Text selectable style={styles.text}>
                        {error.name}: {error.message}
                    </Text>
                    {error.stack ? (
                        <Text selectable style={styles.text}>
                            {'\n'}
                            {error.stack}
                        </Text>
                    ) : null}
                    {componentStack ? (
                        <Text selectable style={styles.text}>
                            {'\n'}Component stack:{componentStack}
                        </Text>
                    ) : null}
                </ScrollView>
                <TouchableOpacity style={styles.button} onPress={this.reset}>
                    <Text style={styles.buttonText}>Try again</Text>
                </TouchableOpacity>
            </View>
        );
    }
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#000000',
        paddingTop: 48,
        paddingHorizontal: 16,
        paddingBottom: 24,
    },
    heading: {
        color: '#FFFFFF',
        fontSize: 20,
        fontWeight: '700',
        marginBottom: 12,
    },
    scroll: {
        flex: 1,
    },
    text: {
        color: '#FFFFFF',
        fontSize: 12,
    },
    button: {
        marginTop: 12,
        borderWidth: 1,
        borderColor: '#FFFFFF',
        borderRadius: 8,
        paddingVertical: 12,
        alignItems: 'center',
    },
    buttonText: {
        color: '#FFFFFF',
        fontSize: 14,
        fontWeight: '600',
    },
});
