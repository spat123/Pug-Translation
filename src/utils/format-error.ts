/** Turn API / fetch error payloads into a readable string (never `[object Object]`). */
export function formatErrorDetail(value: unknown): string {
    if (value == null) return '';
    if (typeof value === 'string') return value;
    if (typeof value === 'number' || typeof value === 'boolean') return String(value);
    if (value instanceof Error) return value.message;
    if (Array.isArray(value)) {
        return value.map(formatErrorDetail).filter(Boolean).join('; ');
    }
    if (typeof value === 'object') {
        const obj = value as Record<string, unknown>;
        if (typeof obj.message === 'string' && obj.message.trim()) return obj.message;
        if (typeof obj.error === 'string' && obj.error.trim()) return obj.error;
        if (obj.error != null) return formatErrorDetail(obj.error);
        if (typeof obj.detail === 'string') return obj.detail;
        try {
            const json = JSON.stringify(value);
            if (json && json !== '{}') return json;
        } catch {
            /* ignore */
        }
    }
    return String(value);
}
