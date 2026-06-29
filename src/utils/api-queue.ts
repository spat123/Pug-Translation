/**
 * Serializes async tasks with a minimum gap between starts (rate limiting).
 */
export class ApiQueue {
    private lastStartMs = 0;
    private chain: Promise<unknown> = Promise.resolve();

    constructor(private readonly minGapMs: number = 120) {}

    enqueue<T>(task: () => Promise<T>): Promise<T> {
        const run = async (): Promise<T> => {
            const now = Date.now();
            const waitMs = Math.max(0, this.minGapMs - (now - this.lastStartMs));
            if (waitMs > 0) {
                await new Promise((resolve) => setTimeout(resolve, waitMs));
            }
            this.lastStartMs = Date.now();
            return task();
        };

        const result = this.chain.then(run, run) as Promise<T>;
        this.chain = result.then(
            () => undefined,
            () => undefined
        );
        return result;
    }
}

/** Shared queue for all translation API calls. */
export const translationApiQueue = new ApiQueue(120);
