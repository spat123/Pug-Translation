import { translateText } from './clients/google-translate-client';
import { translateTextLibre } from './clients/libre-translate-client';
import { translateTextMyMemory } from './clients/my-memory-client';
import { translateTextAzure } from './clients/azure-translate-client';
import { DEFAULT_TRANSLATION_API, type TranslationApiChoice } from '../messages';
import { getAzureCredentials } from '../config/azure-credentials';
import { getTranslationAbortSignal } from './translation-cancel';
import { translationApiQueue } from '../utils/api-queue';

export type { TranslationApiChoice };

/** @deprecated Используйте выбор API из UI / clientStorage */
export const DEV_API_CHOICE: TranslationApiChoice = DEFAULT_TRANSLATION_API;

export async function callTranslateAPI(
    text: string,
    targetLang: string,
    sourceLang: string = 'auto',
    apiChoice: TranslationApiChoice = DEFAULT_TRANSLATION_API
): Promise<string> {
    const signal = getTranslationAbortSignal();
    return translationApiQueue.enqueue(async () => {
        switch (apiChoice) {
            case 'azure': {
                console.log(`  [API] Azure Translator (source: ${sourceLang})`);
                const creds = await getAzureCredentials();
                return translateTextAzure(
                    text,
                    targetLang,
                    sourceLang,
                    creds.key,
                    creds.region,
                    signal
                );
            }
            case 'libre':
                console.log(`  [API] LibreTranslate (source: ${sourceLang})`);
                return translateTextLibre(text, targetLang, sourceLang, signal);
            case 'mymemory':
                console.log(`  [API] MyMemory (source: ${sourceLang})`);
                return translateTextMyMemory(text, targetLang, sourceLang, signal);
            case 'google':
            default:
                console.log(`  [API] Google Translate`);
                return translateText(text, targetLang, signal);
        }
    });
}
