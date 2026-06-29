/**
 * Эвристика 1: Если перевод отличается от оригинала ТОЛЬКО регистром
 * или внутренними пробелами, возвращает ОРИГИНАЛЬНЫЙ текст сегмента.
 * Иначе возвращает null (чтобы использовать перевод).
 * @param originalSegmentText Оригинальный текст сегмента.
 * @param translatedText Переведенный текст сегмента.
 * @returns Оригинальный текст или null.
 */
export function restoreCaseIfOnlyCaseOrSpaceChanged(
    originalSegmentText: string,
    translatedText: string
): string | null {
    const originalNormalized = originalSegmentText.toLowerCase().replace(/\s+/g, '');
    const translatedNormalized = translatedText.toLowerCase().replace(/\s+/g, '');

    if (originalNormalized === translatedNormalized && originalNormalized.length > 0) {
        console.log(
            `  [Heuristic 1] Case/space mismatch detected. Using original: '${originalSegmentText}'`
        );
        return originalSegmentText; // Используем оригинал
    }
    return null; // Используем перевод
}

/**
 * Эвристика 2: Ищет слова с "нестандартной" капитализацией в оригинале
 * и пытается восстановить их регистр в переведенном тексте.
 * @param originalText Оригинальный текст сегмента.
 * @param translatedText Переведенный текст сегмента (возможно, уже обработанный эвристикой 1).
 * @returns Текст с восстановленной капитализацией.
 */
export function restoreCapitalization(originalText: string, translatedText: string): string {
    // Regex для поиска:
    // 1. Слов с внутренними заглавными (PillReminder)
    // 2. Слов полностью из заглавных (API, но > 1 буквы)
    // 3. Слов с заглавной не в начале текста/предложения (возможно, имена)
    const regex =
        /\b([A-Z]+[a-z]+[A-Z][A-Za-z]*)\b|\b([A-Z]{2,})\b|(?<!^|\.\s+|\s-|\s"|\s'|\s\()([A-Z][a-z]+(?:\b|(?=\s)))(?!\s*\.)/g;
    let match;
    const potentialProperNouns = new Set<string>();

    while ((match = regex.exec(originalText)) !== null) {
        potentialProperNouns.add(match[1] || match[2] || match[3]);
    }

    if (potentialProperNouns.size === 0) {
        return translatedText; // Нет слов для проверки
    }

    console.log(
        `  [Heuristic 2] Potential proper nouns in '${originalText}':`,
        Array.from(potentialProperNouns)
    );

    let correctedText = translatedText;
    potentialProperNouns.forEach((origWord) => {
        // Ищем lowercase версию как целое слово (регистронезависимо)
        const lowerOrigWord = origWord.toLowerCase();
        // Правильно экранируем для new RegExp
        const escapedLowerOrigWord = lowerOrigWord.replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&');
        const searchRegex = new RegExp(`\\b${escapedLowerOrigWord}\\b`, 'gi');

        let replaced = false;
        correctedText = correctedText.replace(searchRegex, (foundMatch) => {
            if (foundMatch.toLowerCase() === lowerOrigWord) {
                console.log(
                    `  [Heuristic 2] Restoring case: Replacing '${foundMatch}' with '${origWord}'`
                );
                replaced = true;
                return origWord; // Заменяем на оригинал
            }
            return foundMatch; // Оставляем как есть
        });
        if (!replaced) {
            console.log(
                `  [Heuristic 2] Word '${lowerOrigWord}' not found as whole word in '${correctedText}', skipping replacement for '${origWord}'.`
            );
        }
    });

    return correctedText;
}

/**
 * Эвристика 3: Конвертер валют. Распознает суммы с валютами и конвертирует их
 * в валюту целевого языка с соответствующим символом.
 * @param originalText Оригинальный текст сегмента.
 * @param targetLang Целевой язык перевода.
 * @returns Текст с конвертированными суммами или null если не найдено сумм.
 */
import { getUsdPerUnit } from './exchange-rates';

export async function convertCurrenciesInText(
    originalText: string,
    targetLang: string
): Promise<string | null> {
    // Регулярное выражение для поиска сумм с валютами
    // Поддерживает форматы: 100 000 ₽, $100, €50, £25, 1000руб, 500 USD и т.д.
    // допускаем пробел, неразрывный пробел или запятую как разделитель тысяч
    const currencyRegex =
        /(\d{1,3}(?:[,\s\u00A0]?\d{3})*(?:[.,]\d{1,2})?)\s*(₽|руб|р|rub|usd|\$|eur|€|gbp|£|₸|kzt|тг\.?|тенге)/gi;

    let hasConversions = false;
    let result = originalText;

    // Because convertCurrency is async, we need to process matches sequentially
    const parts: Array<string> = [];
    let lastIndex = 0;
    let m: RegExpExecArray | null;
    currencyRegex.lastIndex = 0;
    while ((m = currencyRegex.exec(originalText)) !== null) {
        const idx = m.index;
        const pre = originalText.slice(lastIndex, idx);
        parts.push(pre);
        const amountRaw = m[1];
        const currencyRaw = m[2];
        const numeric = parseFloat(amountRaw.replace(/\s/g, '').replace(',', '.'));
        try {
            const converted = await convertCurrency(numeric, currencyRaw.toLowerCase(), targetLang);
            if (converted) {
                hasConversions = true;
                parts.push(converted);
            } else {
                parts.push(m[0]);
            }
        } catch (e) {
            console.error('[Currency] conversion error for', m[0], e);
            parts.push(m[0]);
        }
        lastIndex = currencyRegex.lastIndex;
    }
    parts.push(originalText.slice(lastIndex));
    result = parts.join('');

    return hasConversions ? result : null;
}

/**
 * Конвертирует сумму из одной валюты в валюту целевого языка.
 * @param amount Сумма для конвертации.
 * @param sourceCurrency Исходная валюта (руб, usd, eur, gbp).
 * @param targetLang Целевой язык (ru, en, de, fr, etc.).
 * @returns Отформатированная строка с новой суммой и валютой или null если не поддерживается.
 */
async function convertCurrency(
    amount: number,
    sourceCurrency: string,
    targetLang: string
): Promise<string | null> {
    try {
        const usdPerUnit = await getUsdPerUnit();

        // Нормализация исходной валюты
        const src = sourceCurrency.toLowerCase();
        let sourceKey: string | null = null;
        if (['$', 'usd', 'us$', 'dollar'].includes(src)) sourceKey = 'usd';
        else if (['€', 'eur', 'euro'].includes(src)) sourceKey = 'eur';
        else if (['£', 'gbp', 'pound'].includes(src)) sourceKey = 'gbp';
        else if (['₽', 'руб', 'р', 'rub'].includes(src)) sourceKey = 'rub';
        else if (['₸', 'kzt', 'тг', 'тг.', 'тенге'].includes(src)) sourceKey = 'kzt';
        else if (usdPerUnit[src]) sourceKey = src;
        if (!sourceKey) return null;

        const sourceRateUSD = usdPerUnit[sourceKey];

        // Определяем целевую валюту (префикс BCP47: zh-CN → zh)
        const targetLangNorm = targetLang.toLowerCase().split('-')[0];
        let targetCurrencyCode = 'USD';
        switch (targetLangNorm) {
            case 'ru':
            case 'rus':
                targetCurrencyCode = 'RUB';
                break;
            case 'en':
            case 'eng':
                targetCurrencyCode = 'USD';
                break;
            case 'de':
            case 'ger':
                targetCurrencyCode = 'EUR';
                break;
            case 'fr':
            case 'fre':
                targetCurrencyCode = 'EUR';
                break;
            case 'es':
            case 'spa':
                targetCurrencyCode = 'EUR';
                break;
            case 'it':
            case 'ita':
                targetCurrencyCode = 'EUR';
                break;
            case 'et':
            case 'est':
                targetCurrencyCode = 'EUR';
                break;
            case 'ro':
            case 'rum':
                targetCurrencyCode = 'RON';
                break;
            case 'gb':
            case 'gbr':
                targetCurrencyCode = 'GBP';
                break;
            case 'kk':
            case 'kaz':
                targetCurrencyCode = 'KZT';
                break;
            default:
                targetCurrencyCode = 'USD';
        }

        const targetKey = targetCurrencyCode.toLowerCase();
        const targetRateUSD = usdPerUnit[targetKey] ?? usdPerUnit['usd'];

        const amountInUSD = amount * sourceRateUSD;
        const amountInTarget = amountInUSD / targetRateUSD;

        const localeByLang: Record<string, string> = {
            ru: 'ru-RU',
            en: 'en-US',
            de: 'de-DE',
            fr: 'fr-FR',
            es: 'es-ES',
            it: 'it-IT',
            gb: 'en-GB',
            et: 'et-EE',
            ro: 'ro-RO',
            kk: 'kk-KZ',
        };
        const locale = localeByLang[targetLangNorm] || 'en-US';

        let formatted: string;
        try {
            if (typeof Intl !== 'undefined' && (Intl as any).NumberFormat) {
                const formatter = new Intl.NumberFormat(locale, {
                    style: 'currency',
                    currency: targetCurrencyCode,
                    maximumFractionDigits: 0,
                });
                formatted = formatter.format(Math.round(amountInTarget));
            } else {
                throw new Error('Intl not available');
            }
        } catch (e) {
            const rounded = Math.round(amountInTarget);
            const formattedNumber = rounded.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
            const symbolMap: Record<string, string> = {
                USD: '$',
                EUR: '€',
                GBP: '£',
                RUB: '₽',
                KZT: '₸',
                RON: 'lei',
            };
            const symbol = symbolMap[targetCurrencyCode] || targetCurrencyCode;
            if (
                targetCurrencyCode === 'USD' ||
                targetCurrencyCode === 'EUR' ||
                targetCurrencyCode === 'GBP'
            ) {
                formatted = `${symbol}${formattedNumber}`;
            } else {
                formatted = `${formattedNumber} ${symbol}`;
            }
        }

        console.log(
            `  [Currency] Converted ${amount} ${sourceCurrency.toUpperCase()} -> ${formatted} for lang ${targetLang}`
        );
        return formatted;
    } catch (err) {
        console.error('[Currency] convertCurrency failed:', err);
        return null;
    }
}
