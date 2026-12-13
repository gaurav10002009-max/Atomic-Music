import * as SQLite from 'expo-sqlite';
import { SCHEMA_STATEMENTS } from './schema';

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

const initDatabase = async (): Promise<SQLite.SQLiteDatabase> => {
    const db = await SQLite.openDatabaseAsync('atomic_music.db');
    try {
        await db.execAsync('PRAGMA foreign_keys = ON;');
        for (const statement of SCHEMA_STATEMENTS) {
            await db.execAsync(statement);
        }
        // Local-device tracks were removed from the app: drop any leftovers
        // (cascades to favorites, playlist entries and history).
        try {
            await db.runAsync("DELETE FROM tracks WHERE provider_id = 'local';");
            await db.runAsync('DELETE FROM kv_cache WHERE expires_at < ?;', [
                Date.now() - 7 * 24 * 60 * 60 * 1000,
            ]);
        } catch (error) {
            console.warn('Database maintenance failed:', error);
        }
        return db;
    } catch (error) {
        try {
            await db.closeAsync();
        } catch {
            // ignore close failure
        }
        throw error;
    }
};

// Single shared promise: concurrent callers at startup reuse one open + migration.
// If initialization fails, the next call retries instead of caching the failure.
export const getDatabase = (): Promise<SQLite.SQLiteDatabase> => {
    if (!dbPromise) {
        dbPromise = initDatabase().catch((error) => {
            dbPromise = null;
            throw error;
        });
    }
    return dbPromise;
};
