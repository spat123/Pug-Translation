import { DEFAULT_LIBRE_BASE_URL } from './libre-storage';

/** Hostnames allowed without extra manifest entry (built-in + synced via libre-domains.local). */
export const BUILTIN_LIBRE_ORIGINS = new Set([
    'https://libretranslate.de',
    'https://libretranslate.com',
    'https://translate.argosopentech.com',
    DEFAULT_LIBRE_BASE_URL,
]);

export function normalizeLibreOrigin(url: string): string | null {
    try {
        const parsed = new URL(url.trim());
        return parsed.origin;
    } catch {
        return null;
    }
}

export function isLikelyAllowedLibreOrigin(url: string): boolean {
    const origin = normalizeLibreOrigin(url);
    if (!origin) return false;
    return BUILTIN_LIBRE_ORIGINS.has(origin);
}
