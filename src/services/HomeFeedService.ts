import { getCache, setCache } from '../db/queries/cache';
import { providerRegistry } from '../providers/ProviderRegistry';
import { UnifiedTrack } from '../providers/types';
import { settle } from '../utils/async';

export interface FeedShelf {
    id: string;
    title: string;
    tracks: UnifiedTrack[];
}

const FEED_KEY = 'feed:home:v2';
const FEED_TTL_MS = 3 * 60 * 60 * 1000;

/** Last feed, even if stale, so Home paints instantly while fresh data loads. */
export const loadCachedFeed = (): Promise<FeedShelf[] | null> => getCache<FeedShelf[]>(FEED_KEY, true);

export const fetchHomeFeed = async (): Promise<FeedShelf[]> => {
    const [trending, charts] = await Promise.all([
        settle(providerRegistry.getTrending(20), [] as UnifiedTrack[]),
        settle(providerRegistry.getCharts(2), []),
    ]);
    const shelves: FeedShelf[] = [];
    if (trending.length > 0) shelves.push({ id: 'trending', title: 'Trending Now', tracks: trending });
    for (const chart of charts) {
        shelves.push({ id: `chart-${chart.id}`, title: chart.title, tracks: chart.tracks });
    }
    if (shelves.length > 0) await setCache(FEED_KEY, shelves, FEED_TTL_MS);
    return shelves;
};
