import axios from 'axios';

const AUDIUS_DISCOVERY_URL = 'https://api.audius.co';
const APP_NAME = 'AtomicMusic';

let cachedHost: string | null = null;

export interface AudiusTrack {
    id: string;
    title: string;
    duration: number;
    genre?: string;
    user: {
        name: string;
    };
    artwork?: {
        '150x150'?: string;
        '480x480'?: string;
        '1000x1000'?: string;
    };
}

export const getAudiusHost = async (): Promise<string> => {
    if (cachedHost) {
        return cachedHost;
    }

    try {
        const response = await axios.get<{ data: string[] }>(AUDIUS_DISCOVERY_URL, {
            timeout: 8000,
        });
        const hosts = response.data?.data;
        if (Array.isArray(hosts) && hosts.length > 0) {
            cachedHost = hosts[0];
            return cachedHost;
        }
    } catch (error) {
        console.warn('Audius host discovery failed, using fallback:', error);
    }

    return 'https://discoveryprovider.audius.co';
};

export const getAudiusStreamUrl = (trackId: string, host: string): string => {
    return `${host}/v1/tracks/${trackId}/stream?app_name=${APP_NAME}`;
};

export const searchAudiusTracks = async (
    query: string,
    limit = 20
): Promise<{ tracks: AudiusTrack[]; host: string }> => {
    const host = await getAudiusHost();
    const response = await axios.get<{ data: AudiusTrack[] }>(
        `${host}/v1/tracks/search`,
        {
            params: {
                query,
                app_name: APP_NAME,
                limit,
            },
            timeout: 10000,
        }
    );

    return {
        tracks: response.data?.data ?? [],
        host,
    };
};

export const getAudiusTrending = async (
    limit = 20
): Promise<{ tracks: AudiusTrack[]; host: string }> => {
    const host = await getAudiusHost();
    const response = await axios.get<{ data: AudiusTrack[] }>(
        `${host}/v1/tracks/trending`,
        {
            params: {
                app_name: APP_NAME,
                limit,
            },
            timeout: 10000,
        }
    );

    return {
        tracks: response.data?.data ?? [],
        host,
    };
};
