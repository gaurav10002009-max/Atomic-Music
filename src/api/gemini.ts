import axios from 'axios';
import { getDatabase } from '../db/database';

export interface ListeningProfile {
    topLanguages: { language: string; count: number }[];
    topArtists: { artist: string; plays: number }[];
    earlySkippedArtists: string[];
    dominantTimeOfDay: string;
}

export interface GeneratedPlaylistSuggestion {
    title: string;
    description: string;
    searchQueries: string[];
}

export const buildListeningProfile = async (): Promise<ListeningProfile> => {
    const db = await getDatabase();

    const topLanguages = await db.getAllAsync<{ language: string; count: number }>(
        `SELECT t.language, COUNT(*) as count
         FROM playback_history h
         INNER JOIN tracks t ON t.id = h.track_id
         WHERE t.language IS NOT NULL AND t.language != 'unknown'
         GROUP BY t.language
         ORDER BY count DESC
         LIMIT 5;`
    );

    const topArtists = await db.getAllAsync<{ artist: string; plays: number }>(
        `SELECT t.artist, COUNT(*) as plays
         FROM playback_history h
         INNER JOIN tracks t ON t.id = h.track_id
         WHERE h.was_skipped_early = 0
         GROUP BY t.artist
         ORDER BY plays DESC
         LIMIT 5;`
    );

    const skippedRows = await db.getAllAsync<{ artist: string }>(
        `SELECT DISTINCT t.artist
         FROM playback_history h
         INNER JOIN tracks t ON t.id = h.track_id
         WHERE h.was_skipped_early = 1
         LIMIT 5;`
    );

    const timeRow = await db.getFirstAsync<{ time_of_day: string }>(
        `SELECT time_of_day, COUNT(*) as c
         FROM playback_history
         GROUP BY time_of_day
         ORDER BY c DESC
         LIMIT 1;`
    );

    return {
        topLanguages,
        topArtists,
        earlySkippedArtists: skippedRows.map((r) => r.artist),
        dominantTimeOfDay: timeRow?.time_of_day ?? 'evening',
    };
};

export const generateGeminiMixes = async (
    apiKey: string,
    profile: ListeningProfile
): Promise<GeneratedPlaylistSuggestion[]> => {
    if (!apiKey.trim()) {
        throw new Error('Gemini API key is required. Add it in Settings.');
    }

    const prompt = `You are a music curator for Atomic Music. Based on this listener profile, generate 2 personalized daily playlists in strict JSON array format.
Profile:
- Top Languages: ${JSON.stringify(profile.topLanguages)}
- Replayed Artists: ${JSON.stringify(profile.topArtists)}
- Early Skipped Artists (avoid): ${JSON.stringify(profile.earlySkippedArtists)}
- Dominant Time of Day: ${profile.dominantTimeOfDay}

Return ONLY a valid JSON array of objects with keys: "title" (string), "description" (string), and "searchQueries" (array of 3-4 short song/artist search strings).`;

    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(
        apiKey.trim()
    )}`;

    const response = await axios.post(
        url,
        {
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: {
                responseMimeType: 'application/json',
                temperature: 0.7,
            },
        },
        { timeout: 15000 }
    );

    const rawText: string =
        response.data?.candidates?.[0]?.content?.parts?.[0]?.text ?? '[]';
    const parsed = JSON.parse(rawText);

    if (!Array.isArray(parsed)) {
        return [];
    }

    return parsed.map((item: any) => ({
        title: String(item.title || 'AI Daily Mix'),
        description: String(item.description || 'Personalized for your listening profile'),
        searchQueries: Array.isArray(item.searchQueries)
            ? item.searchQueries.map(String)
            : [],
    }));
};
