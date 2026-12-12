import * as SQLite from 'expo-sqlite';
import { SCHEMA_STATEMENTS } from './schema';

let dbInstance: SQLite.SQLiteDatabase | null = null;

export const getDatabase = async (): Promise<SQLite.SQLiteDatabase> => {
    if (dbInstance) {
        return dbInstance;
    }

    const db = await SQLite.openDatabaseAsync('atomic_music.db');
    await db.execAsync('PRAGMA foreign_keys = ON;');

    for (const statement of SCHEMA_STATEMENTS) {
        await db.execAsync(statement);
    }

    dbInstance = db;
    return db;
};
