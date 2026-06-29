export const LIBRE_API_KEY_STORAGE = 'libreTranslateApiKey';
export const LIBRE_BASE_URL_STORAGE = 'libreTranslateBaseUrl';

/** Default public instance (may require a free API key from portal.libretranslate.com). */
export const DEFAULT_LIBRE_BASE_URL = 'https://libretranslate.de';

export interface LibreCredentials {
    apiKey: string;
    baseUrl: string;
}
