/**
 * Translates text using the unofficial Google Translate API.
 */
import { TranslationCancelledError } from '../translation-cancel';
import { fetchWithRetry } from '../../utils/fetch-with-retry';

export async function translateText(
    text: string,
    targetLang: string,
    signal?: AbortSignal
): Promise<string> {
    if (!text.trim()) {
        return text;
    }

    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${targetLang}&dt=t&q=${encodeURIComponent(text)}`;

    try {
        const response = await fetchWithRetry(url, undefined, { signal });

        if (!response.ok) {
            let errorText = `HTTP error ${response.status}`;
            try {
                const errorData = await response.text();
                if (errorData.length > 0 && errorData.length < 500) {
                    errorText = `${errorText}: ${errorData}`;
                }
            } catch {
                /* ignore */
            }
            throw new Error(errorText);
        }

        const data = await response.json();

        if (
            Array.isArray(data) &&
            Array.isArray(data[0]) &&
            Array.isArray(data[0][0]) &&
            typeof data[0][0][0] === 'string'
        ) {
            return data[0].map((segment: string[]) => segment[0]).join('');
        }

        console.error('Unexpected response structure from Google Translate API:', data);
        throw new Error('Could not parse translation response.');
    } catch (error) {
        if (error instanceof TranslationCancelledError) throw error;
        console.error('Google Translate API request failed:', error);
        throw new Error(
            `Translation failed: ${error instanceof Error ? error.message : String(error)}`
        );
    }
}
