import { getSaavnLaunchData, getSaavnRecommendations, SaavnAlbum, SaavnSong } from '../api/saavn';
import { getYTCharts, getYTHomeBrowse, getYTRadio, YTAlbum, YTTrack } from '../api/ytmusic';
import { getCache, setCache } from '../db/queries/cache';
import { providerRegistry } from '../providers/ProviderRegistry';
import { UnifiedTrack } from '../providers/types';
import { settle, withTimeout } from '../utils/async';
import { decodeEntities, resizeArtwork, sameSong } from '../utils/text';
import { getRecentlyPlayed, getTasteProfile, timeOfDayTitle } from './SmartMixService';

export interface FeedShelf {
    id: string;
    title: string;
    tracks: UnifiedTrack[];
}

export interface FeedAlbum {
    id: string;
    providerId: 'saavn' | 'ytmusic';
    providerAlbumId: string;
    title: string;
    artist: string;
    artworkUrl?: string;
    year?: string;
    token?: string;
}

export interface EditorialPick {
    id: string;
    eyebrow: string;
    title: string;
    subtitle: string;
    artworkUrl?: string;
    track?: UnifiedTrack;
    tracks?: UnifiedTrack[];
    album?: FeedAlbum;
    /** Two-colour fallback shown behind / instead of artwork. */
    gradient?: [string, string];
}

export interface HomeFeedData {
    topPicks: EditorialPick[];
    popularAlbums: FeedAlbum[];
    shelves: FeedShelf[];
}

const FEED_KEY = 'feed:home:v3';
const FEED_TTL_MS = 3 * 60 * 60 * 1000;

const ytTrackToUnified = (yt: YTTrack): UnifiedTrack => ({
    id: `ytmusic:${yt.videoId}`,
    providerId: 'ytmusic',
    providerTrackId: yt.videoId,
    title: yt.title,
    artist: yt.artist,
    album: yt.album,
    duration: yt.durationSec,
    artworkUrl: yt.thumbnail,
    language: 'unknown',
});

const saavnTrackToUnified = (s: SaavnSong): UnifiedTrack => {
    const artistsArr = s.more_info?.artistMap?.primary_artists ?? s.more_info?.artistMap?.artists;
    const artist =
        Array.isArray(artistsArr) && artistsArr.length > 0
            ? artistsArr.map((a) => decodeEntities(a.name)).filter(Boolean).join(', ')
            : decodeEntities(s.primary_artists ?? s.subtitle ?? s.more_info?.singers ?? '');
    return {
        id: `saavn:${s.id}`,
        providerId: 'saavn',
        providerTrackId: s.id,
        title: decodeEntities(s.title ?? s.song),
        artist,
        album: decodeEntities(s.more_info?.album ?? s.album),
        duration: Number(s.more_info?.duration ?? s.duration ?? 0),
        artworkUrl: resizeArtwork(s.image, 500),
        language: s.language ?? 'unknown',
        encryptedMediaUrl: s.more_info?.encrypted_media_url ?? s.encrypted_media_url,
        hasHighQuality: s.more_info?.['320kbps'] === 'true',
    };
};

const saavnAlbumToFeed = (a: SaavnAlbum): FeedAlbum => ({
    id: `saavn_album:${a.id}`,
    providerId: 'saavn',
    providerAlbumId: a.id,
    title: a.title,
    artist: a.artist,
    artworkUrl: a.image,
    year: a.year,
    token: a.token,
});

const ytAlbumToFeed = (a: YTAlbum): FeedAlbum => ({
    id: `yt_album:${a.browseId}`,
    providerId: 'ytmusic',
    providerAlbumId: a.browseId,
    title: a.title,
    artist: a.artist,
    artworkUrl: a.thumbnail,
    year: a.year,
});

export const loadCachedFeed = (): Promise<HomeFeedData | null> =>
    getCache<HomeFeedData>(FEED_KEY, true);

export const fetchHomeFeed = async (): Promise<HomeFeedData> => {
    const [trending, charts, ytHome, ytChartsRaw, saavnLaunch] = await Promise.all([
        settle(providerRegistry.getTrending(20), [] as UnifiedTrack[]),
        settle(providerRegistry.getCharts(4), []),
        settle(getYTHomeBrowse(), { tracks: [] as YTTrack[], albums: [] as YTAlbum[] }),
        settle(getYTCharts(20), [] as YTTrack[]),
        settle(getSaavnLaunchData(), { albums: [] as SaavnAlbum[], trending: [] as SaavnSong[] }),
    ]);

    const ytHomeTracks = ytHome.tracks.map(ytTrackToUnified);
    const ytChartTracks = ytChartsRaw.map(ytTrackToUnified);
    const saavnLaunchTracks = saavnLaunch.trending.map(saavnTrackToUnified);

    const shelves: FeedShelf[] = [];
    if (trending.length > 0) {
        shelves.push({ id: 'trending', title: 'Trending Now', tracks: trending });
    } else if (saavnLaunchTracks.length > 0) {
        shelves.push({ id: 'trending', title: 'Trending Now', tracks: saavnLaunchTracks });
    }
    if (ytChartTracks.length > 0) {
        shelves.push({ id: 'yt-charts', title: 'YouTube Music Top Charts', tracks: ytChartTracks });
    }
    for (const chart of charts) {
        shelves.push({ id: `chart-${chart.id}`, title: chart.title, tracks: chart.tracks });
    }

    const popularAlbums: FeedAlbum[] = [];
    const seenAlbums = new Set<string>();
    for (const a of [...saavnLaunch.albums.map(saavnAlbumToFeed), ...ytHome.albums.map(ytAlbumToFeed)]) {
        const key = `${a.title.toLowerCase()}::${a.artist.toLowerCase()}`;
        if (!seenAlbums.has(key)) {
            seenAlbums.add(key);
            popularAlbums.push(a);
        }
    }

    const topPicks: EditorialPick[] = [];
    const pickTracks = [...ytHomeTracks, ...trending, ...saavnLaunchTracks];
    const seenPickIds = new Set<string>();
    const labels = ['FEATURED PICK', 'NEW & NOTEWORTHY', 'ESSENTIAL HIT', 'EDITOR CHOICE', 'ON REPEAT'];
    for (const t of pickTracks) {
        if (seenPickIds.has(t.id)) continue;
        seenPickIds.add(t.id);
        topPicks.push({
            id: `pick-${t.id}`,
            eyebrow: labels[topPicks.length % labels.length],
            title: t.title,
            subtitle: t.artist || 'Featured Track',
            artworkUrl: t.artworkUrl,
            track: t,
            tracks: pickTracks,
        });
        if (topPicks.length >= 4) break;
    }
    for (const album of popularAlbums.slice(0, 4)) {
        topPicks.push({
            id: `pick-${album.id}`,
            eyebrow: 'FEATURED ALBUM',
            title: album.title,
            subtitle: album.artist || 'Album',
            artworkUrl: album.artworkUrl,
            album,
        });
    }

    const feed: HomeFeedData = {
        topPicks,
        popularAlbums: popularAlbums.slice(0, 20),
        shelves,
    };

    if (shelves.length > 0 || popularAlbums.length > 0 || topPicks.length > 0) {
        await setCache(FEED_KEY, feed, FEED_TTL_MS);
    }
    return feed;
};

// ---------------------------------------------------------------------------
// Personalised feed (zero API keys): built from the on-device taste profile,
// then expanded with YouTube Music radio + JioSaavn recommendations.
// ---------------------------------------------------------------------------

export interface BecauseShelf {
    id: string;
    artist: string;
    title: string;
    tracks: UnifiedTrack[];
}

export interface PersonalFeed {
    topPicks: EditorialPick[];
    recent: UnifiedTrack[];
    because: BecauseShelf[];
}

const PERSONAL_TTL_MS = 2 * 60 * 60 * 1000;
const GRADIENTS: [string, string][] = [
    ['#FF375F', '#5E2BFF'],
    ['#FF9F0A', '#FF375F'],
    ['#30D158', '#0A84FF'],
    ['#BF5AF2', '#0A84FF'],
    ['#FF453A', '#FF9F0A'],
];

const fetchRelated = async (seed: UnifiedTrack, limit = 20): Promise<UnifiedTrack[]> => {
    let related: UnifiedTrack[] = [];
    if (seed.providerId === 'ytmusic') {
        const yt = await settle(withTimeout(getYTRadio(seed.providerTrackId, limit), 10000), [] as YTTrack[]);
        related = yt.map(ytTrackToUnified);
    } else if (seed.providerId === 'saavn') {
        const sv = await settle(
            withTimeout(getSaavnRecommendations(seed.providerTrackId, limit), 10000),
            [] as SaavnSong[]
        );
        related = sv.map(saavnTrackToUnified);
    }
    if (related.length === 0) {
        related = await settle(withTimeout(providerRegistry.getRelated(seed, limit), 12000), [] as UnifiedTrack[]);
    }
    return related;
};

const dedupe = (tracks: UnifiedTrack[], exclude: Set<string>, limit: number): UnifiedTrack[] => {
    const out: UnifiedTrack[] = [];
    for (const t of tracks) {
        if (exclude.has(t.id) || out.some((o) => o.id === t.id || sameSong(o, t))) continue;
        out.push(t);
        if (out.length >= limit) break;
    }
    return out;
};

const interleave = (lists: UnifiedTrack[][]): UnifiedTrack[] => {
    const out: UnifiedTrack[] = [];
    const max = Math.max(0, ...lists.map((l) => l.length));
    for (let i = 0; i < max; i++) for (const l of lists) if (l[i]) out.push(l[i]);
    return out;
};

const firstArtwork = (tracks: UnifiedTrack[]) => tracks.find((t) => t.artworkUrl)?.artworkUrl;

/**
 * Live "Top Picks for You", "Replay: All Time", "Because you listened to [Artist]" and "Recently Played".
 * Returns only the offline parts (recent) until the user has some listening history.
 */
export const buildPersonalFeed = async (): Promise<PersonalFeed> => {
    const [recent, profile] = await Promise.all([getRecentlyPlayed(15), getTasteProfile()]);
    if (profile.totalEvents === 0 || profile.topTracks.length === 0) {
        return { topPicks: [], recent, because: [] };
    }

    const seeds = profile.topTracks.slice(0, 3);
    const artists = profile.topArtists.slice(0, 2);
    const key = `feed:personal:v1:${seeds.map((s) => s.id).join('|')}:${artists.map((a) => a.name).join('|')}`;

    const picks: EditorialPick[] = [];
    let gradientIndex = 0;
    const nextGradient = () => GRADIENTS[gradientIndex++ % GRADIENTS.length];
    const heard = profile.heardIds;

    // 1) Made for You: radio / recommendations seeded by what you like right now (cached).
    let madeForYou = await getCache<UnifiedTrack[]>(key);
    if (!madeForYou) {
        const lists = await Promise.all(seeds.map((seed) => fetchRelated(seed, 20)));
        madeForYou = dedupe(interleave(lists), heard, 30);
        if (madeForYou.length >= 5) await setCache(key, madeForYou, PERSONAL_TTL_MS);
    }
    if (madeForYou.length >= 5) {
        picks.push({
            id: 'pick-made-for-you',
            eyebrow: 'Made for You',
            title: 'Your Mix',
            subtitle: 'New music picked for you',
            artworkUrl: firstArtwork(madeForYou),
            tracks: madeForYou,
            gradient: nextGradient(),
        });
    }

    // 2) Replay: All Time
    if (profile.allTimeTracks.length >= 3) {
        const replay = profile.allTimeTracks.slice(0, 30);
        picks.push({
            id: 'pick-replay-all-time',
            eyebrow: 'Made for You',
            title: 'Replay: All Time',
            subtitle: 'Your all-time favourites',
            artworkUrl: firstArtwork(replay),
            tracks: replay,
            gradient: nextGradient(),
        });
    }

    // 3) Time-of-day mix
    if (profile.timeOfDayTracks.length >= 3) {
        const timed = profile.timeOfDayTracks.slice(0, 30);
        picks.push({
            id: 'pick-time-of-day',
            eyebrow: 'Made for You',
            title: timeOfDayTitle(),
            subtitle: 'Based on when you listen',
            artworkUrl: firstArtwork(timed),
            tracks: timed,
            gradient: nextGradient(),
        });
    }

    // 4) Because you listened to [Artist]
    const because: BecauseShelf[] = [];
    for (const artist of artists) {
        const seed =
            profile.topTracks.find((t) => t.artist.toLowerCase().includes(artist.name.toLowerCase())) ?? seeds[0];
        const related = dedupe(await fetchRelated(seed, 25), heard, 20);
        if (related.length < 4) continue;
        because.push({
            id: `because-${artist.name}`,
            artist: artist.name,
            title: `Because you listened to ${artist.name}`,
            tracks: related,
        });
        picks.push({
            id: `pick-because-${artist.name}`,
            eyebrow: 'Because you listened to',
            title: artist.name,
            subtitle: 'More like this',
            artworkUrl: firstArtwork(related),
            tracks: related,
            gradient: nextGradient(),
        });
    }

    return { topPicks: picks, recent, because };
};
