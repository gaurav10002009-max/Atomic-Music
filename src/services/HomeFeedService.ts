import { getSaavnLaunchData, SaavnAlbum, SaavnSong } from '../api/saavn';
import { getYTCharts, getYTHomeBrowse, YTAlbum, YTTrack } from '../api/ytmusic';
import { getCache, setCache } from '../db/queries/cache';
import { providerRegistry } from '../providers/ProviderRegistry';
import { UnifiedTrack } from '../providers/types';
import { settle } from '../utils/async';
import { decodeEntities, resizeArtwork } from '../utils/text';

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
