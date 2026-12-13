import { getDatabase } from '../database';

export const getSearchHistory = async (limit = 15): Promise<string[]> => {
    try {
        const db = await getDatabase();
        const rows = await db.getAllAsync<{ query: string }>(
            'SELECT query FROM search_history ORDER BY searched_at DESC LIMIT ?;',
            [limit]
        );
        return rows.map((r) => r.query);
    } catch {
        return [];
    }
};

export const addSearchHistory = async (query: string): Promise<void> => {
    const trimmed = query.trim();
    if (trimmed.length < 2) return;
    try {
        const db = await getDatabase();
        await db.runAsync(
            'INSERT OR REPLACE INTO search_history (query, searched_at) VALUES (?, ?);',
            [trimmed, Date.now()]
        );
    } catch (error) {
        console.warn('Failed to save search history:', error);
    }
};

export const removeSearchHistoryItem = async (query: string): Promise<void> => {
    try {
        const db = await getDatabase();
        await db.runAsync('DELETE FROM search_history WHERE query = ?;', [query]);
    } catch {
        // ignore
    }
};

export const clearSearchHistory = async (): Promise<void> => {
    try {
        const db = await getDatabase();
        await db.runAsync('DELETE FROM search_history;');
    } catch (error) {
        console.warn('Failed to clear search history:', error);
    }
};
