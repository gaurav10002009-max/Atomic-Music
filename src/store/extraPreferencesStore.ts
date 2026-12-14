import { create } from 'zustand';

/**
 * Small preferences store for the toggles added in the Apple Music polish pass
 * (Autoplay default + Use Listening History). Persisted with AsyncStorage when it is
 * installed; otherwise the values simply live for the session.
 */
const STORAGE_KEY = 'atomic.extraPrefs.v1';

let storage: any = null;
try {
    // Optional dependency: a missing package must never break the bundle or tsc.
    const asyncStoragePkg = '@react-native-async-storage/async-storage';
    storage = require(asyncStoragePkg).default;
} catch {
    storage = null;
}

interface ExtraPrefsState {
    autoplay: boolean;
    useListeningHistory: boolean;
    setAutoplay: (value: boolean) => void;
    setUseListeningHistory: (value: boolean) => void;
}

const persist = (state: Pick<ExtraPrefsState, 'autoplay' | 'useListeningHistory'>) => {
    try {
        void storage
            ?.setItem(
                STORAGE_KEY,
                JSON.stringify({ autoplay: state.autoplay, useListeningHistory: state.useListeningHistory })
            )
            ?.catch?.(() => undefined);
    } catch {
        // best effort
    }
};

export const useExtraPrefsStore = create<ExtraPrefsState>((set, get) => ({
    autoplay: true,
    useListeningHistory: true,
    setAutoplay: (autoplay) => {
        set({ autoplay });
        persist(get());
    },
    setUseListeningHistory: (useListeningHistory) => {
        set({ useListeningHistory });
        persist(get());
    },
}));

try {
    void storage
        ?.getItem(STORAGE_KEY)
        ?.then((raw: string | null) => {
            if (!raw) return;
            const parsed = JSON.parse(raw);
            useExtraPrefsStore.setState({
                autoplay: parsed.autoplay !== false,
                useListeningHistory: parsed.useListeningHistory !== false,
            });
        })
        ?.catch?.(() => undefined);
} catch {
    // best effort
}
