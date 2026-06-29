import { TranslationCancelledError } from '../translation/translation-cancel';

function sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

function isAbortError(error: unknown): boolean {
    return (
        error instanceof DOMException && error.name === 'AbortError'
    );
}

export interface FetchWithRetryOptions {
    maxAttempts?: number;
    baseDelayMs?: number;
    retryStatuses?: number[];
    signal?: AbortSignal;
}

/**
 * fetch with exponential backoff on network errors and selected HTTP statuses (e.g. 429).
 */
export async function fetchWithRetry(
    input: RequestInfo,
    init?: RequestInit,
    options: FetchWithRetryOptions = {}
): Promise<Response> {
    const maxAttempts = options.maxAttempts ?? 3;
    const baseDelayMs = options.baseDelayMs ?? 400;
    const retryStatuses = options.retryStatuses ?? [429, 502, 503, 504];
    const signal = options.signal ?? init?.signal;

    let lastError: unknown;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        if (signal?.aborted) {
            throw new TranslationCancelledError();
        }

        try {
            const response = await fetch(input, { ...init, signal });
            if (retryStatuses.includes(response.status) && attempt < maxAttempts) {
                await sleep(baseDelayMs * attempt);
                continue;
            }
            return response;
        } catch (error) {
            if (isAbortError(error) || signal?.aborted) {
                throw new TranslationCancelledError();
            }
            lastError = error;
            if (attempt < maxAttempts) {
                await sleep(baseDelayMs * attempt);
            }
        }
    }

    throw lastError instanceof Error ? lastError : new Error(String(lastError));
}
