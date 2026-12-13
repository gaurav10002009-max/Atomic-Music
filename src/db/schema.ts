export const SCHEMA_STATEMENTS = [
    `CREATE TABLE IF NOT EXISTS tracks (
        id TEXT PRIMARY KEY,
        provider_id TEXT NOT NULL,
        provider_track_id TEXT NOT NULL,
        title TEXT NOT NULL,
        artist TEXT NOT NULL,
        album TEXT,
        duration INTEGER NOT NULL,
        artwork_url TEXT,
        stream_url TEXT,
        language TEXT DEFAULT 'unknown',
        local_path TEXT,
        is_offline INTEGER DEFAULT 0,
        created_at INTEGER NOT NULL
    );`,
    `CREATE TABLE IF NOT EXISTS playlists (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        description TEXT,
        thumbnail_url TEXT,
        is_ai_generated INTEGER DEFAULT 0,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
    );`,
    `CREATE TABLE IF NOT EXISTS playlist_tracks (
        playlist_id TEXT NOT NULL,
        track_id TEXT NOT NULL,
        position INTEGER NOT NULL,
        added_at INTEGER NOT NULL,
        PRIMARY KEY (playlist_id, track_id),
        FOREIGN KEY (playlist_id) REFERENCES playlists(id) ON DELETE CASCADE,
        FOREIGN KEY (track_id) REFERENCES tracks(id) ON DELETE CASCADE
    );`,
    `CREATE TABLE IF NOT EXISTS saved_albums (
        id TEXT PRIMARY KEY,
        provider_id TEXT NOT NULL,
        provider_album_id TEXT NOT NULL,
        title TEXT NOT NULL,
        artist TEXT NOT NULL,
        artwork_url TEXT,
        year TEXT,
        saved_at INTEGER NOT NULL
    );`,
    `CREATE TABLE IF NOT EXISTS saved_album_tracks (
        album_id TEXT NOT NULL,
        track_id TEXT NOT NULL,
        position INTEGER NOT NULL,
        PRIMARY KEY (album_id, track_id),
        FOREIGN KEY (album_id) REFERENCES saved_albums(id) ON DELETE CASCADE,
        FOREIGN KEY (track_id) REFERENCES tracks(id) ON DELETE CASCADE
    );`,
    `CREATE TABLE IF NOT EXISTS favorites (
        track_id TEXT PRIMARY KEY,
        favorited_at INTEGER NOT NULL,
        FOREIGN KEY (track_id) REFERENCES tracks(id) ON DELETE CASCADE
    );`,
    `CREATE TABLE IF NOT EXISTS playback_history (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        track_id TEXT NOT NULL,
        played_at INTEGER NOT NULL,
        duration_listened INTEGER NOT NULL,
        completed INTEGER DEFAULT 0,
        was_skipped_early INTEGER DEFAULT 0,
        time_of_day TEXT NOT NULL,
        FOREIGN KEY (track_id) REFERENCES tracks(id) ON DELETE CASCADE
    );`,
    `CREATE TABLE IF NOT EXISTS lyrics_cache (
        track_id TEXT PRIMARY KEY,
        is_synced INTEGER DEFAULT 0,
        plain_lyrics TEXT,
        synced_lyrics_json TEXT,
        fetched_at INTEGER NOT NULL,
        FOREIGN KEY (track_id) REFERENCES tracks(id) ON DELETE CASCADE
    );`,
    `CREATE TABLE IF NOT EXISTS search_history (
        query TEXT PRIMARY KEY,
        searched_at INTEGER NOT NULL
    );`,
    `CREATE TABLE IF NOT EXISTS app_settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
    );`,
    `CREATE TABLE IF NOT EXISTS kv_cache (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL,
        expires_at INTEGER NOT NULL
    );`,
    `CREATE INDEX IF NOT EXISTS idx_tracks_language ON tracks(language);`,
    `CREATE INDEX IF NOT EXISTS idx_history_track ON playback_history(track_id);`,
    `CREATE INDEX IF NOT EXISTS idx_history_time ON playback_history(played_at);`,
    `CREATE INDEX IF NOT EXISTS idx_playlist_tracks_pos ON playlist_tracks(playlist_id, position);`,
    `CREATE INDEX IF NOT EXISTS idx_search_history_time ON search_history(searched_at DESC);`,
    `CREATE INDEX IF NOT EXISTS idx_saved_albums_time ON saved_albums(saved_at DESC);`,
];
