/// <reference types="@figma/plugin-typings" />

/** Отправляет ошибку перевода в UI (единый формат: payload — строка). */
export function postTranslationError(message: string): void {
    figma.ui.postMessage({ type: 'translationError', payload: message });
}

export function postTranslationComplete(): void {
    figma.ui.postMessage({ type: 'translationComplete' });
}

export function postProgressUpdate(processed: number, total: number): void {
    figma.ui.postMessage({ type: 'progressUpdate', payload: { processed, total } });
}

export function postMultiProgressUpdate(
    mainProcessed: number,
    mainTotal: number,
    currentNodeName?: string
): void {
    figma.ui.postMessage({
        type: 'multiProgressUpdate',
        payload: { mainProcessed, mainTotal, currentNodeName },
    });
}

/** Отправляет ошибку словаря в UI (единый формат: payload — строка). */
export function postDictionaryError(message: string, requestId?: string): void {
    figma.ui.postMessage({
        type: 'dictionaryError',
        payload: message,
        ...(requestId !== undefined ? { requestId } : {}),
    });
}
