/**
 * Извлекает текст ошибки из сообщений plugin ↔ UI.
 * Поддерживает legacy-форматы (top-level `error`, строковый `payload`).
 */
export function extractErrorMessage(payload: unknown, rest?: Record<string, unknown>): string {
    if (typeof payload === 'string' && payload.trim()) {
        return payload;
    }
    if (payload && typeof payload === 'object' && 'error' in payload) {
        const nested = (payload as { error?: unknown }).error;
        if (typeof nested === 'string' && nested.trim()) {
            return nested;
        }
    }
    if (rest && typeof rest.error === 'string' && rest.error.trim()) {
        return rest.error;
    }
    return 'An unknown error occurred.';
}
