import { getDatabase } from '../database';

export const getCache = async <T>(key: string, allowStale = false): Promise<T | null> => {
    try {
        const db = await getDatabase();
        const row = await db.getFirstAsync<{ value: string; expires_at: number }>(
            'SELECT value, expires_at FROM kv_cache WHERE key = ?;',
            [key]
        );
        if (!row) return null;
        if (!allowStale && row.expires_at < Date.now()) return null;
        return JSON.parse(row.value) as T;
    } catch {
        return null;
    }
};

export const setCache = async (key: string, value: unknown, ttlMs: number): Promise<void> => {
    try {
        const db = await getDatabase();
        await db.runAsync(
            'INSERT OR REPLACE INTO kv_cache (key, value, expires_at) VALUES (?, ?, ?);',
            [key, JSON.stringify(value), Date.now() + ttlMs]
        );
    } catch {
        // cache is best-effort
    }
};

export const deleteCache = async (key: string): Promise<void> => {
    try {
        const db = await getDatabase();
        await db.runAsync('DELETE FROM kv_cache WHERE key = ?;', [key]);
    } catch {
        // ignore
    }
};
