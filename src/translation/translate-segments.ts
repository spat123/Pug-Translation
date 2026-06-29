/// <reference types="@figma/plugin-typings" />

import { restoreStylesForSegments } from '../style-restorer';
import {
    restoreCaseIfOnlyCaseOrSpaceChanged,
    restoreCapitalization,
    convertCurrenciesInText,
} from '../heuristics';
import {
    findConceptByText,
    saveSegmentTranslationToDictionary,
    findConceptByTextInAnyLanguage,
} from '../dictionary-storage';
import { callTranslateAPI, type TranslationApiChoice } from './translation-api';
import { isLibrarySaveEnabled } from '../config/library-save-target';
import { throwIfTranslationCancelled, TranslationCancelledError } from './translation-cancel';

const TEXT_SEGMENT_FIELDS = [
    'fontName',
    'fontSize',
    'fontWeight',
    'textDecoration',
    'textCase',
    'lineHeight',
    'letterSpacing',
    'fills',
    'fillStyleId',
    'listOptions',
    'indentation',
    'hyperlink',
    'paragraphIndent',
    'paragraphSpacing',
] as const;

export interface TranslateTextNodeOptions {
    targetLang: string;
    sourceLangForAPI: string;
    targetLibraryId: string | null;
    apiChoice: TranslationApiChoice;
    logPrefix?: string;
}

export interface TranslateTextNodeResult {
    translated: number;
    skipped: number;
    errors: string[];
}

async function shouldConvertCurrencies(): Promise<boolean> {
    try {
        const flag = await figma.clientStorage.getAsync('useLiveRates');
        return flag !== false;
    } catch {
        return true;
    }
}

/**
 * Переводит все стилизованные сегменты одного TextNode и восстанавливает форматирование.
 */
export async function translateTextNodeSegments(
    node: TextNode,
    options: TranslateTextNodeOptions,
    fallbackMap: Record<string, FontName>
): Promise<TranslateTextNodeResult> {
    const { targetLang, sourceLangForAPI, targetLibraryId, apiChoice, logPrefix = '' } = options;
    const result: TranslateTextNodeResult = { translated: 0, skipped: 0, errors: [] };

    const segments = node.getStyledTextSegments([...TEXT_SEGMENT_FIELDS]);
    let segmentErrors: string[] = [];
    let skippedSegments = 0;
    const originalFullText = node.characters;
    const saveToLibrary = isLibrarySaveEnabled(targetLibraryId);
    const libraryIdForLookup = saveToLibrary ? targetLibraryId : null;

    const segmentResults: Array<{ index: number; text: string; skipped: boolean }> = [];

    for (let segmentIndex = 0; segmentIndex < segments.length; segmentIndex++) {
        throwIfTranslationCancelled();
        const segment = segments[segmentIndex];
        const originalSegmentText = segment.characters;
        const leadingSpaceMatch = originalSegmentText.match(/^( +)/);
        const trailingSpaceMatch = originalSegmentText.match(/( +)$/);
        const leadingSpace = leadingSpaceMatch ? leadingSpaceMatch[1] : '';
        const trailingSpace = trailingSpaceMatch ? trailingSpaceMatch[1] : '';
        const textToTranslate = originalSegmentText.trim();

        if (!textToTranslate) {
            segmentResults.push({ index: segmentIndex, text: originalSegmentText, skipped: true });
            continue;
        }

        try {
            let translated: string;
            let finalText: string | null = null;

            let foundConcept: Awaited<ReturnType<typeof findConceptByText>> | Awaited<
                ReturnType<typeof findConceptByTextInAnyLanguage>
            > | null = null;
            if (saveToLibrary && libraryIdForLookup) {
                foundConcept =
                    sourceLangForAPI !== 'auto'
                        ? await findConceptByText(
                              libraryIdForLookup,
                              sourceLangForAPI,
                              textToTranslate
                          )
                        : await findConceptByTextInAnyLanguage(
                              libraryIdForLookup,
                              textToTranslate
                          );
            }
            const translationFromDictionary = foundConcept?.translations[targetLang];

            if (translationFromDictionary !== undefined && translationFromDictionary !== null) {
                translated = translationFromDictionary;
                finalText = leadingSpace + translated + trailingSpace;
            } else {
                translated = await callTranslateAPI(
                    textToTranslate,
                    targetLang,
                    sourceLangForAPI,
                    apiChoice
                );
                finalText = restoreCaseIfOnlyCaseOrSpaceChanged(originalSegmentText, translated);
                if (finalText === null) {
                    finalText = leadingSpace + translated + trailingSpace;
                }
                if (finalText !== null) {
                    finalText = restoreCapitalization(originalSegmentText, finalText);
                }
                if (await shouldConvertCurrencies()) {
                    const base = finalText !== null ? finalText : translated;
                    const converted = await convertCurrenciesInText(base, targetLang);
                    if (converted !== null) {
                        finalText = converted;
                    }
                }
                if (saveToLibrary && libraryIdForLookup && finalText !== null) {
                    await saveSegmentTranslationToDictionary(
                        libraryIdForLookup,
                        textToTranslate,
                        sourceLangForAPI,
                        targetLang,
                        finalText
                    );
                }
            }

            segmentResults.push({
                index: segmentIndex,
                text: finalText !== null ? finalText : originalSegmentText,
                skipped: false,
            });
        } catch (segmentError: unknown) {
            if (segmentError instanceof TranslationCancelledError) {
                throw segmentError;
            }
            const segmentErrorMessage =
                segmentError instanceof Error ? segmentError.message : String(segmentError);
            console.error(`${logPrefix} Segment ${segmentIndex} error:`, segmentErrorMessage);
            segmentErrors.push(`Seg ${segmentIndex}: ${segmentErrorMessage}`);
            segmentResults.push({ index: segmentIndex, text: originalSegmentText, skipped: true });
        }
    }

    const resultsForRestorer: PromiseSettledResult<{
        index: number;
        text: string;
        skipped: boolean;
    }>[] = segmentResults.map((r) => ({ status: 'fulfilled' as const, value: r }));

    const finalTranslatedTextParts: string[] = [];

    for (let k = 0; k < segments.length; k++) {
        const originalSegment = segments[k];
        const segmentResult = segmentResults[k];
        const segmentTextToAppend = segmentResult?.text ?? originalSegment.characters;
        if (segmentResult?.skipped) skippedSegments++;
        finalTranslatedTextParts.push(segmentTextToAppend);

        if (k < segments.length - 1) {
            const gapStart = originalSegment.end;
            const gapEnd = segments[k + 1].start;
            if (gapStart < gapEnd) {
                finalTranslatedTextParts.push(originalFullText.substring(gapStart, gapEnd));
            }
        }
    }

    const fullTranslatedText = finalTranslatedTextParts.join('');

    if (segmentErrors.length > 0) {
        result.errors.push(`${node.name.substring(0, 15)}: ${segmentErrors.join('; ')}`);
    }

    if (skippedSegments === segments.length && segments.length > 0) {
        result.skipped++;
    } else {
        node.characters = fullTranslatedText;
        if (node.characters.length > 0) {
            try {
                await restoreStylesForSegments(
                    node,
                    segments as unknown as readonly StyledTextSegment[],
                    resultsForRestorer,
                    fallbackMap
                );
                result.translated++;
            } catch (restoreError: unknown) {
                const msg =
                    restoreError instanceof Error ? restoreError.message : String(restoreError);
                result.errors.push(`Style restore error for ${node.name.substring(0, 15)}: ${msg}`);
            }
        } else if (segments.length > 0) {
            result.skipped++;
        }
    }

    return result;
}
