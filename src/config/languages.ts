import type { LanguageOption } from '../language-types';
import type { TranslationApiChoice } from '../messages';

export const languageOptions: LanguageOption[] = [
    { name: 'English', code: 'en' },
    { name: 'Russian', code: 'ru' },
    { name: 'Estonian', code: 'et' },
    { name: 'German', code: 'de' },
    { name: 'French', code: 'fr' },
    { name: 'Spanish', code: 'es' },
    { name: 'Italian', code: 'it' },
    { name: 'Portuguese', code: 'pt' },
    { name: 'Romanian', code: 'ro' },
    { name: 'Japanese', code: 'ja' },
    { name: 'Kazakh', code: 'kk' },
    { name: 'Korean', code: 'ko' },
    { name: 'Chinese (Simp)', code: 'zh-CN' },
    { name: 'Polish', code: 'pl' },
    { name: 'Turkish', code: 'tr' },
    { name: 'Ukrainian', code: 'uk' },
];

export const apiOptions: { name: string; code: TranslationApiChoice }[] = [
    { name: 'Google Translate', code: 'google' },
    { name: 'Azure Translator', code: 'azure' },
    { name: 'LibreTranslate', code: 'libre' },
    { name: 'MyMemory', code: 'mymemory' },
];

/** Map plugin language codes to Azure Translator locale codes */
export function toAzureLanguageCode(code: string): string {
    if (code === 'zh-CN') return 'zh-Hans';
    if (code === 'auto') return '';
    return code;
}

/** Map plugin language codes to LibreTranslate codes */
export function toLibreLanguageCode(code: string): string {
    if (code === 'zh-CN') return 'zh';
    if (code === 'auto') return 'auto';
    return code;
}
