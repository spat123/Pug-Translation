import {
    DEFAULT_LIBRE_BASE_URL,
    LIBRE_API_KEY_STORAGE,
    LIBRE_BASE_URL_STORAGE,
    type LibreCredentials,
} from './libre-storage';

export async function getLibreCredentials(): Promise<LibreCredentials> {
    try {
        const [apiKey, baseUrl] = await Promise.all([
            figma.clientStorage.getAsync(LIBRE_API_KEY_STORAGE),
            figma.clientStorage.getAsync(LIBRE_BASE_URL_STORAGE),
        ]);
        return {
            apiKey: typeof apiKey === 'string' ? apiKey : '',
            baseUrl:
                typeof baseUrl === 'string' && baseUrl.trim()
                    ? baseUrl.trim().replace(/\/$/, '')
                    : DEFAULT_LIBRE_BASE_URL,
        };
    } catch (e) {
        console.error('[Libre] Error reading credentials:', e);
        return { apiKey: '', baseUrl: DEFAULT_LIBRE_BASE_URL };
    }
}

export async function saveLibreCredentials(apiKey: string, baseUrl: string): Promise<void> {
    const normalizedUrl = baseUrl.trim().replace(/\/$/, '') || DEFAULT_LIBRE_BASE_URL;
    await Promise.all([
        figma.clientStorage.setAsync(LIBRE_API_KEY_STORAGE, apiKey.trim()),
        figma.clientStorage.setAsync(LIBRE_BASE_URL_STORAGE, normalizedUrl),
    ]);
}

export function maskLibreKey(key: string): string {
    if (!key) return '';
    if (key.length <= 4) return '****';
    return `${'*'.repeat(Math.min(key.length - 4, 8))}${key.slice(-4)}`;
}
