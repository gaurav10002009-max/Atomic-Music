# Atomic Music — Android System Architecture & Implementation Blueprint

## 1. Directory Structure

```
atomic-music/
├── .github/
│   └── workflows/
│       └── build-apk.yml                      # Automated Android APK compilation on push
├── assets/
│   ├── fonts/                                 # Custom fonts (Inter, SpaceGrotesk, etc.)
│   ├── icons/                                 # App launcher & notification icons
│   └── images/                                # Default placeholder album art
├── plans/
│   └── architecture-plan.md                   # System architectural blueprint
├── src/
│   ├── api/
│   │   ├── audius.ts                          # Audius host discovery & streaming API client
│   │   ├── gemini.ts                          # Google Gemini API client for playlist generation
│   │   └── lrclib.ts                          # LRCLIB API client for synced/plain lyrics
│   ├── components/
│   │   ├── common/
│   │   │   ├── Button.tsx                     # Metallic gold touchable components
│   │   │   ├── Chip.tsx                       # Language & filter chips (Hindi, English, etc.)
│   │   │   ├── Header.tsx                     # Sticky AMOLED header with search trigger
│   │   │   └── ModalContainer.tsx             # Gold-accented bottom sheets & dialogs
│   │   ├── lyrics/
│   │   │   ├── LyricsLine.tsx                 # Animated lyric line item with tap-to-seek
│   │   │   └── SyncedLyricsView.tsx           # Auto-scrolling synced lyrics viewer
│   │   ├── player/
│   │   │   ├── AlbumArtGlow.tsx               # Ambient blurred gold/dominant glow background
│   │   │   ├── MiniPlayer.tsx                 # Glassmorphic floating mini-player with gold border
│   │   │   ├── PlaybackControls.tsx           # Play/pause, skip, shuffle, repeat buttons
│   │   │   ├── ProgressBar.tsx                # Scrubbable timeline slider with timestamps
│   │   │   ├── QueueDrawer.tsx                # Drag-to-reorder swipeable queue sheet
│   │   │   └── SleepTimerModal.tsx            # Sleep timer selection sheet
│   │   └── track/
│   │   │   ├── TrackCard.tsx                  # Grid/carousel card item (#121212 surface)
│   │   │   ├── TrackListItem.tsx              # Row item with swipe-to-queue gesture
│   │   │   └── TrackMenuModal.tsx             # Context menu (Favorite, Add to Playlist, Info)
│   ├── config/
│   │   ├── constants.ts                       # App configuration, limits, defaults
│   │   └── theme.ts                           # AMOLED Black (#000000), #121212, Gold (#D4AF37/#F5C518)
│   ├── db/
│   │   ├── database.ts                        # SQLite instance initialization & migrations
│   │   ├── queries/
│   │   │   ├── history.ts                     # Play counts, early skips, listening history
│   │   │   ├── offline.ts                     # Downloaded track records & cache mapping
│   │   │   ├── playlists.ts                   # Playlist CRUD and track associations
│   │   │   └── tracks.ts                      # Cached track metadata queries
│   │   └── schema.ts                          # SQL table definitions and DDL migrations
│   ├── hooks/
│   │   ├── useAudioPlayer.ts                  # Reactive wrapper around TrackPlayer playback state
│   │   ├── useDebounce.ts                     # Search input debouncer for UTF-8/Devanagari queries
│   │   ├── useOfflineDownloads.ts             # Download state manager & storage auditor
│   │   ├── useSleepTimer.ts                   # Sleep timer countdown & auto-pause listener
│   │   └── useSyncedLyrics.ts                 # LRCLIB polling, LRC parser, and timestamp syncer
│   ├── navigation/
│   │   ├── AppNavigator.tsx                   # Root navigation container & modal stack
│   │   ├── BottomTabNavigator.tsx             # AMOLED bottom navigation tabs
│   │   └── types.ts                           # React Navigation TypeScript declarations
│   ├── providers/
│   │   ├── AudiusProvider.ts                  # Audius streaming provider implementation
│   │   ├── CustomEndpointProvider.ts          # Pluggable regional catalog provider
│   │   ├── LocalDeviceProvider.ts             # Android storage audio scanner (MP3/FLAC)
│   │   ├── ProviderRegistry.ts                # Unified aggregator for multi-source search/fetch
│   │   └── types.ts                           # Unified track and provider interface contracts
│   ├── screens/
│   │   ├── AIMixesScreen.tsx                  # Gemini-curated daily playlists & smart recommendations
│   │   ├── HomeScreen.tsx                     # Featured picks, language shelves, recent plays
│   │   ├── LibraryScreen.tsx                  # Local tracks, downloads, favorites, custom playlists
│   │   ├── NowPlayingScreen.tsx               # Full-screen player with lyrics toggle & album glow
│   │   ├── PlaylistDetailScreen.tsx           # Track list viewer for playlists and albums
│   │   ├── SearchScreen.tsx                   # Multi-provider UTF-8 search with language chips
│   │   └── SettingsScreen.tsx                 # Quality, cache purger, Gemini key, theme accents
│   ├── services/
│   │   ├── AudioPlayerService.ts              # Playback service handling Android lock screen & notification
│   │   ├── DownloadService.ts                 # FileSystem background audio downloading & verification
│   │   └── PlaybackTrackerService.ts          # Skip detection, play duration logger for AI profile
│   └── store/
│   │   ├── playerStore.ts                     # Active track, queue, shuffle/repeat Zustand store
│   │   ├── preferencesStore.ts                # Audio quality, API keys, accent preferences
│   │   └── uiStore.ts                         # Mini-player visibility, modal states
├── .env.example                               # Environment template for keys
├── app.json                                   # Expo application configuration & plugins
├── babel.config.js                            # Babel presets & Reanimated plugin
├── index.js                                   # Main entry point registering PlaybackService
├── package.json                               # Dependencies & build scripts
└── tsconfig.json                              # TypeScript strict configuration
```

---

## 2. Required Packages & Tooling Matrix

### Core & Framework
- `expo`: `~52.0.0`
- `react`: `18.3.1`
- `react-native`: `0.76.x`
- `expo-dev-client`: Modular native build support

### Audio Playback & Lock-Screen Notification
- `react-native-track-player`: `^4.1.1` (Industry standard for Android foreground media service, gapless audio, notification action handlers, lock screen artwork, and audio focus management)
- `expo-build-properties`: Config plugin for Android compileSdkVersion, minSdkVersion (24+), and Kotlin/Gradle options

### Storage, Database & Local Filesystem
- `expo-sqlite`: `~15.0.0` (Modern next-gen synchronous/asynchronous SQLite engine)
- `expo-file-system`: `~18.0.0` (Offline track downloads, cache management, directory storage)
- `expo-media-library`: `~17.0.0` (Android local storage scanner for MP3/FLAC/AAC files)

### State Management & Network
- `zustand`: `^5.0.0` (High-performance state management without react render thrashing)
- `axios` / native `fetch`: Network requests for Audius, LRCLIB, and Gemini APIs

### Animations, Gestures & UI
- `react-native-reanimated`: `~3.16.0` (60/120 FPS transitions, album art scale, lyrics scrolling)
- `react-native-gesture-handler`: `~2.20.0` (Swipe-to-queue, scrub gestures, modal dismiss)
- `react-native-screens`: `~4.4.0` (Native screen primitives)
- `react-native-safe-area-context`: `~5.0.0` (AMOLED edge-to-edge status & nav bar padding)
- `@react-navigation/native`: `^7.0.0`
- `@react-navigation/bottom-tabs`: `^7.0.0`
- `@react-navigation/native-stack`: `^7.0.0`
- `expo-linear-gradient`: `~14.0.0` (Metallic gold gradient and dark contrast shadows)
- `expo-blur`: `~14.0.0` (Glassmorphism on mini-player and bottom tabs)
- `lucide-react-native`: Lightweight vector icons

---

## 3. SQLite Database Schema (`db/schema.ts`)

```sql
-- Track Registry: Unified cache for tracks across Audius, Local Storage, and Regional Adapters
CREATE TABLE IF NOT EXISTS tracks (
    id TEXT PRIMARY KEY,
    provider_id TEXT NOT NULL,         -- 'audius' | 'local' | 'custom'
    provider_track_id TEXT NOT NULL,
    title TEXT NOT NULL,
    artist TEXT NOT NULL,
    album TEXT,
    duration INTEGER NOT NULL,          -- Duration in seconds
    artwork_url TEXT,
    stream_url TEXT,
    language TEXT DEFAULT 'unknown',    -- 'hindi' | 'haryanvi' | 'english' | 'punjabi' | 'instrumental'
    local_path TEXT,                    -- Set when downloaded or sourced from local storage
    is_offline INTEGER DEFAULT 0,       -- 1 if available without internet
    created_at INTEGER NOT NULL
);

-- Playlists: User-created or AI-generated collections
CREATE TABLE IF NOT EXISTS playlists (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    description TEXT,
    thumbnail_url TEXT,
    is_ai_generated INTEGER DEFAULT 0,  -- 1 if generated by Gemini AI
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
);

-- Playlist Tracks junction table
CREATE TABLE IF NOT EXISTS playlist_tracks (
    playlist_id TEXT NOT NULL,
    track_id TEXT NOT NULL,
    position INTEGER NOT NULL,
    added_at INTEGER NOT NULL,
    PRIMARY KEY (playlist_id, track_id),
    FOREIGN KEY (playlist_id) REFERENCES playlists(id) ON DELETE CASCADE,
    FOREIGN KEY (track_id) REFERENCES tracks(id) ON DELETE CASCADE
);

-- User Favorites
CREATE TABLE IF NOT EXISTS favorites (
    track_id TEXT PRIMARY KEY,
    favorited_at INTEGER NOT NULL,
    FOREIGN KEY (track_id) REFERENCES tracks(id) ON DELETE CASCADE
);

-- Playback History & Analytics: Powers the Google Gemini AI recommendation engine
CREATE TABLE IF NOT EXISTS playback_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    track_id TEXT NOT NULL,
    played_at INTEGER NOT NULL,         -- Unix timestamp
    duration_listened INTEGER NOT NULL, -- Total seconds listened before skip/finish
    completed INTEGER DEFAULT 0,        -- 1 if played >= 80% of track length
    was_skipped_early INTEGER DEFAULT 0,-- 1 if skipped within first 15 seconds
    time_of_day TEXT NOT NULL,          -- 'morning' | 'afternoon' | 'evening' | 'night'
    FOREIGN KEY (track_id) REFERENCES tracks(id) ON DELETE CASCADE
);

-- Lyrics Cache: Avoids re-fetching from LRCLIB
CREATE TABLE IF NOT EXISTS lyrics_cache (
    track_id TEXT PRIMARY KEY,
    is_synced INTEGER DEFAULT 0,        -- 1 if timestamped LRC lines present
    plain_lyrics TEXT,
    synced_lyrics_json TEXT,            -- Serialized JSON array of { timestampMs, text }
    fetched_at INTEGER NOT NULL,
    FOREIGN KEY (track_id) REFERENCES tracks(id) ON DELETE CASCADE
);

-- Settings & Key-Value Configuration Store
CREATE TABLE IF NOT EXISTS app_settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
);

-- Indexes for lightning fast queries
CREATE INDEX IF NOT EXISTS idx_tracks_language ON tracks(language);
CREATE INDEX IF NOT EXISTS idx_history_track ON playback_history(track_id);
CREATE INDEX IF NOT EXISTS idx_history_time ON playback_history(played_at);
CREATE INDEX IF NOT EXISTS idx_playlist_tracks_pos ON playlist_tracks(playlist_id, position);
```

---

## 4. Multi-Language Provider Pattern Architecture

```
                    ┌────────────────────────┐
                    │     UI Search / Home   │
                    └───────────┬────────────┘
                                │
                    ┌───────────▼────────────┐
                    │    ProviderRegistry    │
                    └───────────┬────────────┘
         ┌──────────────────────┼──────────────────────┐
         │                      │                      │
┌────────▼────────┐    ┌────────▼────────┐    ┌────────▼────────┐
│  AudiusProvider │    │LocalDeviceProv. │    │ CustomEndpoint  │
│  (Global/Pop)   │    │(MP3/FLAC Scan)  │    │ (Hindi/Haryanvi)│
└─────────────────┘    └─────────────────┘    └─────────────────┘
```

Unified Track Contract:
```typescript
interface UnifiedTrack {
  id: string; // provider:unique_id
  providerId: 'audius' | 'local' | 'custom';
  providerTrackId: string;
  title: string;
  artist: string;
  album?: string;
  duration: number; // in seconds
  artworkUrl?: string;
  streamUrl: string;
  localPath?: string;
  language?: 'hindi' | 'haryanvi' | 'english' | 'punjabi' | 'instrumental' | 'all';
  isOffline: boolean;
}
```

---

## 5. Five-Phase Implementation Plan

### Phase 1: Project Scaffold, AMOLED Theme & Core Audio Engine
- Initialize Expo project with TypeScript, custom Android configuration (`app.json`), and native dev client setup.
- Configure AMOLED palette (`#000000`, `#121212`, metallic gold `#D4AF37`/`#F5C518`, crisp white `#FFFFFF`).
- Configure `react-native-track-player` with background playback service, lock screen notification controls, and audio focus handlers.
- Build bottom tab navigation: Home, Search, Library, AI Mixes.
- Verify: Audio playback in background with Android notification controls and theme tokens.

### Phase 2: Unified Provider Layer & Multi-Language Music Library
- Implement [`src/providers/types.ts`](src/providers/types.ts:1) contract.
- Implement [`src/providers/AudiusProvider.ts`](src/providers/AudiusProvider.ts:1) with automatic API host discovery.
- Implement [`src/providers/LocalDeviceProvider.ts`](src/providers/LocalDeviceProvider.ts:1) with storage permission handling and MP3/FLAC indexing.
- Implement [`src/providers/CustomEndpointProvider.ts`](src/providers/CustomEndpointProvider.ts:1) for regional multi-language endpoints (Hindi, Haryanvi, etc.).
- Build [`src/providers/ProviderRegistry.ts`](src/providers/ProviderRegistry.ts:1) with UTF-8 Devanagari query matching and language chip filters.
- Verify: Unified search returning results across Audius, local device files, and regional language tags.

### Phase 3: Player UI, Swipe Gestures & Synced Lyrics Engine
- Build [`src/components/player/MiniPlayer.tsx`](src/components/player/MiniPlayer.tsx:1) with gold trim and smooth expand gesture.
- Build [`src/screens/NowPlayingScreen.tsx`](src/screens/NowPlayingScreen.tsx:1) with ambient album art glow, scrubbing progress bar, queue reordering, and sleep timer.
- Integrate LRCLIB API client in [`src/api/lrclib.ts`](src/api/lrclib.ts:1).
- Implement interactive auto-scrolling lyrics in [`src/components/lyrics/SyncedLyricsView.tsx`](src/components/lyrics/SyncedLyricsView.tsx:1) with tap-to-seek functionality.
- Verify: Seamless transition from mini-player to full-screen view, with active lyrics synchronized to current playback timestamp.

### Phase 4: Local SQLite Database, Offline Downloads & Gemini AI Mixes
- Initialize SQLite schema in [`src/db/database.ts`](src/db/database.ts:1) with tables for tracks, playlists, favorites, history, and lyrics cache.
- Implement skip tracker and analytics logger in [`src/services/PlaybackTrackerService.ts`](src/services/PlaybackTrackerService.ts:1).
- Implement offline download manager in [`src/services/DownloadService.ts`](src/services/DownloadService.ts:1) using `expo-file-system`.
- Integrate Google Gemini API in [`src/api/gemini.ts`](src/api/gemini.ts:1) to generate personalized playlists from SQLite listening history.
- Build UI for AI Mixes, Custom Playlists, and Favorites.
- Verify: Local storage of play counts, offline track playback without Wi-Fi/data, and automated Gemini playlist generation.

### Phase 5: Settings, Polish & Cloud APK Build Automation
- Build [`src/screens/SettingsScreen.tsx`](src/screens/SettingsScreen.tsx:1) with cache clearance, audio quality selector, and API key management.
- Add swipe-to-queue gestures and micro-interactions across list items.
- Write `.github/workflows/build-apk.yml` with automated Android APK release compilation and GitHub artifact upload.
- Verify: APK build succeeds cleanly and runs on real Android devices with pure AMOLED performance.
