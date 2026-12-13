export const withTimeout = <T>(promise: Promise<T>, ms: number, label = 'timeout'): Promise<T> =>
    new Promise<T>((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error(label)), ms);
        promise.then(
            (value) => {
                clearTimeout(timer);
                resolve(value);
            },
            (error) => {
                clearTimeout(timer);
                reject(error);
            }
        );
    });

/** Never rejects: returns `fallback` if the promise fails. */
export const settle = async <T>(promise: Promise<T>, fallback: T): Promise<T> => {
    try {
        return await promise;
    } catch {
        return fallback;
    }
};

export const mapLimit = async <T, R>(
    items: T[],
    limit: number,
    fn: (item: T, index: number) => Promise<R>
): Promise<R[]> => {
    const results = new Array<R>(items.length);
    let next = 0;
    const worker = async () => {
        while (next < items.length) {
            const index = next++;
            results[index] = await fn(items[index], index);
        }
    };
    await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
    return results;
};
