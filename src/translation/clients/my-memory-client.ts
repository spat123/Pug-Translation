/**
 * Translates text using the MyMemory API.
 */
import { getMyMemoryEmail } from '../../config/mymemory-storage';
import { TranslationCancelledError } from '../translation-cancel';
import { fetchWithRetry } from '../../utils/fetch-with-retry';

const MIN_MATCH_QUALITY = 0.5;

export async function translateTextMyMemory(
    text: string,
    targetLang: string,
    sourceLang: string = 'auto',
    signal?: AbortSignal
): Promise<string> {
    if (!text.trim()) {
        return text;
    }

    const langPair = `${sourceLang}|${targetLang}`;
    let apiUrl = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(text)}&langpair=${langPair}`;

    const email = await getMyMemoryEmail();
    if (email) {
        apiUrl += `&de=${encodeURIComponent(email)}`;
    }

    try {
        const response = await fetchWithRetry(apiUrl, undefined, { signal });

        if (!response.ok) {
            throw new Error(`MyMemory API HTTP error ${response.status}: ${response.statusText}`);
        }

        const data = await response.json();

        if (data?.responseData?.translatedText) {
            if (data.responseStatus && data.responseStatus !== 200) {
                throw new Error(
                    `MyMemory API error: ${data.responseDetails || `Status ${data.responseStatus}`}`
                );
            }

            const match = typeof data.responseData.match === 'number' ? data.responseData.match : 1;
            if (match < MIN_MATCH_QUALITY) {
                throw new Error(
                    `MyMemory low confidence (${Math.round(match * 100)}%). Try another API or set contact email for higher limits.`
                );
            }

            return data.responseData.translatedText;
        }

        if (data?.responseStatus && data.responseStatus !== 200) {
            throw new Error(
                `MyMemory API error: ${data.responseDetails || `Status ${data.responseStatus}`}`
            );
        }

        console.error('Unexpected response structure from MyMemory API:', data);
        throw new Error('Could not parse MyMemory response or find translatedText.');
    } catch (error) {
        if (error instanceof TranslationCancelledError) throw error;
        console.error('MyMemory API request failed:', error);
        throw new Error(
            `Translation failed (MyMemory): ${error instanceof Error ? error.message : String(error)}`
        );
    }
}
