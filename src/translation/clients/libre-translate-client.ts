/**
 * Translates text using the LibreTranslate API.
 */
import { TranslationCancelledError } from '../translation-cancel';
import { getLibreCredentials } from '../../config/libre-credentials';
import { DEFAULT_LIBRE_BASE_URL } from '../../config/libre-storage';
import { toLibreLanguageCode } from '../../config/languages';
import { formatErrorDetail } from '../../utils/format-error';
import { fetchWithRetry } from '../../utils/fetch-with-retry';

export async function translateTextLibre(
    text: string,
    targetLang: string,
    sourceLang: string = 'auto',
    signal?: AbortSignal
): Promise<string> {
    if (!text.trim()) {
        return text;
    }

    const { apiKey, baseUrl } = await getLibreCredentials();
    const libreTranslateUrl = `${baseUrl || DEFAULT_LIBRE_BASE_URL}/translate`;
    const libreTarget = toLibreLanguageCode(targetLang);
    const libreSource = toLibreLanguageCode(sourceLang) || 'auto';

    const body: Record<string, unknown> = {
        q: text,
        source: libreSource,
        target: libreTarget,
        format: 'text',
    };
    if (apiKey.trim()) {
        body.api_key = apiKey.trim();
    }

    try {
        const response = await fetchWithRetry(
            libreTranslateUrl,
            {
                method: 'POST',
                body: JSON.stringify(body),
                headers: { 'Content-Type': 'application/json' },
            },
            { retryStatuses: [429, 502, 503, 504], maxAttempts: 3, baseDelayMs: 600, signal }
        );

        if (!response.ok) {
            let detail = response.statusText;
            try {
                const errorData = await response.json();
                detail = formatErrorDetail(errorData?.error ?? errorData) || detail;
            } catch {
                try {
                    const textBody = await response.text();
                    if (textBody) detail = textBody.slice(0, 300);
                } catch {
                    /* ignore */
                }
            }

            if (response.status === 400 && /api key/i.test(detail)) {
                throw new Error(
                    `${detail} Get a free key at https://portal.libretranslate.com or use a self-hosted LibreTranslate URL.`
                );
            }
            if (response.status === 429) {
                throw new Error(
                    `Rate limit exceeded (429). ${detail} Try Azure/Google or add a LibreTranslate API key.`
                );
            }
            throw new Error(`LibreTranslate HTTP ${response.status}: ${detail}`);
        }

        const data = await response.json();

        if (data && typeof data.translatedText === 'string') {
            return data.translatedText;
        }

        console.error('Unexpected response structure from LibreTranslate API:', data);
        throw new Error('Could not parse LibreTranslate response.');
    } catch (error) {
        if (error instanceof TranslationCancelledError) throw error;
        console.error('LibreTranslate API request failed:', error);
        const detailMessage = formatErrorDetail(error);
        throw new Error(`Translation failed (LibreTranslate): ${detailMessage}`);
    }
}
