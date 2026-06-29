/**
 * Translates text using Microsoft Azure Translator (REST v3).
 * Free tier F0: 2M characters/month.
 */
import { TranslationCancelledError } from '../translation-cancel';
import { fetchWithRetry } from '../../utils/fetch-with-retry';
import { toAzureLanguageCode } from '../../config/languages';

const AZURE_TRANSLATE_URL = 'https://api.cognitive.microsofttranslator.com/translate';

export async function translateTextAzure(
    text: string,
    targetLang: string,
    sourceLang: string,
    subscriptionKey: string,
    region: string,
    signal?: AbortSignal
): Promise<string> {
    if (!text.trim()) return text;
    if (!subscriptionKey.trim() || !region.trim()) {
        throw new Error('Azure API key and region are required. Configure them in the plugin UI.');
    }

    const azureTarget = toAzureLanguageCode(targetLang);
    const azureSource = toAzureLanguageCode(sourceLang);
    const params = new URLSearchParams({ 'api-version': '3.0', to: azureTarget });
    if (azureSource) params.set('from', azureSource);

    const url = `${AZURE_TRANSLATE_URL}?${params.toString()}`;

    try {
        const response = await fetchWithRetry(
            url,
            {
                method: 'POST',
                headers: {
                    'Ocp-Apim-Subscription-Key': subscriptionKey,
                    'Ocp-Apim-Subscription-Region': region,
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify([{ Text: text }]),
            },
            { signal }
        );

        if (!response.ok) {
            let detail = `HTTP error ${response.status}`;
            try {
                const errBody = await response.json();
                if (errBody?.error?.message) detail = errBody.error.message;
            } catch {
                /* ignore */
            }
            throw new Error(detail);
        }

        const data = await response.json();
        const translated = data?.[0]?.translations?.[0]?.text;
        if (typeof translated !== 'string') {
            throw new Error('Could not parse Azure Translator response.');
        }
        return translated;
    } catch (error) {
        if (error instanceof TranslationCancelledError) throw error;
        throw error;
    }
}
