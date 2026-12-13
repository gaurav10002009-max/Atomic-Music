import {
    SaavnSong,
    getSaavnCharts,
    getSaavnPlaylistSongs,
    getSaavnRadio,
    getSaavnRecommendations,
    getSaavnTrending,
    searchSaavnSongs,
} from '../api/saavn';
import { decodeEntities, matchScore, primaryArtist, resizeArtwork } from '../utils/text';
import { TrackCollection, UnifiedTrack } from './types';

export const mapSaavnSong = (song: SaavnSong): UnifiedTrack => {
    const info = song.more_info;
    const primary = info?.artistMap?.primary_artists?.map((a) => a.name).filter(Boolean) ?? [];
    const artist = decodeEntities(
        primary.length > 0
            ? primary.join(', ')
            : song.primary_artists || info?.music || song.subtitle?.split(' - ')[0] || 'Unknown Artist'
    );
    const encrypted = info?.encrypted_media_url ?? song.encrypted_media_url;
    return {
        id: `saavn:${song.id}`,
        providerId: 'saavn',
        providerTrackId: song.id,
        title: decodeEntities(song.title ?? song.song),
        artist,
        album: decodeEntities(info?.album ?? song.album) || undefined,
        duration: Number(info?.duration ?? song.duration) || 0,
        artworkUrl: resizeArtwork(song.image, 500),
        streamUrl: '',
        isOffline: false,
        language: song.language,
        year: song.year,
        encryptedMediaUrl: encrypted,
        hasHighQuality: info?.['320kbps'] === 'true',
    };
};

const mapAll = (songs: SaavnSong[]): UnifiedTrack[] => songs.map(mapSaavnSong);

export const saavnProvider = {
    async search(query: string, limit = 20): Promise<UnifiedTrack[]> {
        return mapAll(await searchSaavnSongs(query, limit));
    },

    async getTrending(limit = 25): Promise<UnifiedTrack[]> {
        return mapAll(await getSaavnTrending(limit));
    },

    async getCharts(count = 2, perChart = 15): Promise<TrackCollection[]> {
        const charts = (await getSaavnCharts()).slice(0, count + 2);
        const loaded = await Promise.all(
            charts.map(async (chart): Promise<TrackCollection | null> => {
                try {
                    const tracks = mapAll(await getSaavnPlaylistSongs(chart.token, perChart));
                    return tracks.length > 0 ? { id: chart.id, title: chart.title, tracks } : null;
                } catch {
                    return null;
                }
            })
        );
        return loaded.filter((c): c is TrackCollection => c !== null).slice(0, count);
    },

    /** Find the same recording in the JioSaavn catalog (used to stream YouTube Music tracks). */
    async findMatch(track: UnifiedTrack): Promise<UnifiedTrack | null> {
        if (track.providerId === 'saavn') return track;
        const results = mapAll(
            await searchSaavnSongs(`${track.title} ${primaryArtist(track.artist)}`.trim(), 8)
        );
        let best: UnifiedTrack | null = null;
        let bestScore = 0;
        for (const candidate of results) {
            const score = matchScore(track, candidate);
            if (score > bestScore) {
                best = candidate;
                bestScore = score;
            }
        }
        return bestScore >= 3 ? best : null;
    },

    async getRelated(track: UnifiedTrack, limit = 25): Promise<UnifiedTrack[]> {
        const seed = await this.findMatch(track);
        if (!seed) return [];
        let songs: SaavnSong[] = [];
        try {
            songs = await getSaavnRecommendations(seed.providerTrackId, limit);
        } catch {
            // fall through to radio
        }
        if (songs.length < 5) {
            try {
                songs = [...songs, ...(await getSaavnRadio(seed.providerTrackId, limit))];
            } catch {
                // ignore
            }
        }
        return mapAll(songs);
    },
};
