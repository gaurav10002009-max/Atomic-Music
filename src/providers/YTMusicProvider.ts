import { YTTrack, getYTCharts, getYTRadio, searchYTMusicSongs } from '../api/ytmusic';
import { matchScore, primaryArtist, resizeArtwork } from '../utils/text';
import { UnifiedTrack } from './types';

export const mapYTTrack = (t: YTTrack): UnifiedTrack => ({
    id: `ytmusic:${t.videoId}`,
    providerId: 'ytmusic',
    providerTrackId: t.videoId,
    title: t.title,
    artist: t.artist || 'Unknown Artist',
    album: t.album,
    duration: t.durationSec,
    artworkUrl: resizeArtwork(t.thumbnail, 544),
    streamUrl: '',
    isOffline: false,
});

export const ytMusicProvider = {
    async search(query: string, limit = 20): Promise<UnifiedTrack[]> {
        return (await searchYTMusicSongs(query, limit)).map(mapYTTrack);
    },

    async getCharts(limit = 25): Promise<UnifiedTrack[]> {
        return (await getYTCharts(limit)).map(mapYTTrack);
    },

    /** Find this recording on YouTube Music (used to start a YouTube radio from a JioSaavn track). */
    async findMatch(track: UnifiedTrack): Promise<UnifiedTrack | null> {
        if (track.providerId === 'ytmusic') return track;
        const results = await this.search(`${track.title} ${primaryArtist(track.artist)}`.trim(), 6);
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
        return (await getYTRadio(seed.providerTrackId, limit)).map(mapYTTrack);
    },
};
