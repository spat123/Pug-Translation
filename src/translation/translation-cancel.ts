let cancelRequested = false;
let abortController: AbortController | null = null;

export function resetTranslationCancel(): void {
    cancelRequested = false;
    abortController = new AbortController();
}

export function requestTranslationCancel(): void {
    cancelRequested = true;
    abortController?.abort();
}

export function isTranslationCancelled(): boolean {
    return cancelRequested;
}

export function getTranslationAbortSignal(): AbortSignal | undefined {
    return abortController?.signal;
}

export class TranslationCancelledError extends Error {
    constructor() {
        super('Translation cancelled.');
        this.name = 'TranslationCancelledError';
    }
}

export function throwIfTranslationCancelled(): void {
    if (cancelRequested) {
        throw new TranslationCancelledError();
    }
}

export function throwIfAborted(signal?: AbortSignal): void {
    if (cancelRequested || signal?.aborted) {
        throw new TranslationCancelledError();
    }
}
