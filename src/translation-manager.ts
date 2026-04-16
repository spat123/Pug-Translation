/// <reference types="@figma/plugin-typings" />

// Импорты хелперов и типов
import { findAllTextNodes, collectUniqueFontsFromNodes, preloadFonts, PreloadFontsResult } from './figma-helpers';
// Импорты API клиентов
import { translateText } from './google-translate-client';
import { translateTextLibre } from './libre-translate-client';
import { translateTextMyMemory } from './my-memory-client';

import { restoreStylesForSegments } from './style-restorer';
import { SelectedNodeInfo } from './selection-handler';
// Импортируем наши эвристики
import { restoreCaseIfOnlyCaseOrSpaceChanged, restoreCapitalization, convertCurrenciesInText } from './heuristics';
// Импортируем функции кэширования
import { findConceptByText, addOrUpdateConcept } from './dictionary-storage';

// --- ПЕРЕКЛЮЧАТЕЛЬ API (для разработки) ---
// Возможные значения: 'google', 'libre', 'mymemory'
export const DEV_API_CHOICE: 'google' | 'libre' | 'mymemory' = 'google'; // <-- Добавили export
// const DEV_API_CHOICE: 'google' = 'google'; // Оставим только google временно <-- Удаляем эту строку
// -------------------------------------------

// --- Константы и Переменные Кэширования ---
// КОД УДАЛЕН
// --- КОНЕЦ УДАЛЕННОГО КОДА КЭШИРОВАНИЯ ---

/**
 * Централизованная функция вызова API перевода на основе DEV_API_CHOICE.
 * @param text Текст для перевода.
 * @param targetLang Целевой язык.
 * @param sourceLang Исходный язык (опционально, для API, которые его поддерживают).
 * @returns Промис с переведенным текстом.
 */
async function callTranslateAPI(text: string, targetLang: string, sourceLang: string = 'auto'): Promise<string> {
    switch (DEV_API_CHOICE) {
        case 'libre':
            console.log(`  [API Switch] Using LibreTranslate (source: ${sourceLang})`);
            return translateTextLibre(text, targetLang, sourceLang);
        case 'mymemory':
            // Убираем проверку на 'auto' и fallback. 
            // Теперь UI должен гарантировать, что sourceLang не 'auto' (если это возможно)
            // или API вернет ошибку, которую мы увидим.
            console.log(`  [API Switch] Using MyMemory (source: ${sourceLang})`);
            return translateTextMyMemory(text, targetLang, sourceLang);
        case 'google':
        default:
            console.log(`  [API Switch] Using Google Translate (source: auto)`);
            return translateText(text, targetLang);
    }
}

/**
 * Выполняет перевод для одного выбранного узла.
 * @param nodeInfo Информация о выбранном узле.
 * @param targetLang Целевой язык, выбранный в UI.
 * @param sourceLangForAPI Исходный язык для API (из UI, если MyMemory).
 * @param targetLibraryId ID библиотеки для сохранения перевода (null для авто-кэша).
 */
export async function startSingleTranslation(
    nodeInfo: SelectedNodeInfo, 
    targetLang: string, 
    sourceLangForAPI: string = 'auto',
    targetLibraryId: string | null = null
): Promise<void> {
    console.log(`Starting single translation for node: ${nodeInfo.name} to ${targetLang}. Save target: ${targetLibraryId !== null ? targetLibraryId : '__auto_cached__'}`);
    const baseNode = figma.getNodeById(nodeInfo.id);

    if (!baseNode) {
        figma.notify(`Error: Could not find node ${nodeInfo.name}`, { error: true });
        figma.ui.postMessage({ type: 'translationError', error: `Node ${nodeInfo.name} not found.` });
        return;
    }
    
    // Поддерживаем случай, когда пользователь выделил непосредственно TextNode
    let mainNode: SceneNode | TextNode;
    if ((baseNode as any).type === 'TEXT') {
        mainNode = baseNode as TextNode;
    } else if ('children' in baseNode) {
        mainNode = baseNode as SceneNode;
    } else {
        figma.notify(`Selected node ${nodeInfo.name} cannot contain text layers.`, { error: true });
        figma.ui.postMessage({ type: 'translationError', error: `Selected node type does not support text.` });
        return;
    }

    try {
        // Если mainNode — TextNode, обрабатываем его напрямую
        const textNodesToTranslate = (mainNode as any).type === 'TEXT' ? [mainNode as TextNode] : findAllTextNodes([mainNode as SceneNode]);
        const totalNodes = textNodesToTranslate.length;
        if (totalNodes === 0) {
            figma.notify('No text layers found in the selection.');
            figma.ui.postMessage({ type: 'translationComplete' });
            return;
        }
        console.log(`Found ${totalNodes} text nodes to translate.`);
        figma.ui.postMessage({ type: 'progressUpdate', payload: { processed: 0, total: totalNodes } });

        const uniqueFonts = collectUniqueFontsFromNodes(textNodesToTranslate);
        console.log(`Found ${uniqueFonts.length} unique fonts/styles to load.`);
        let fallbackMap: Record<string, FontName> = {};
        if (uniqueFonts.length > 0) {
            const preload: PreloadFontsResult = await preloadFonts(uniqueFonts);
            fallbackMap = preload.fallbackMap || {};
            if (preload.failed.length > 0) {
                console.warn('[Translation] Some fonts are unavailable and have no fallback:', preload.failed.map(f => `${f.family} ${f.style}`).join(', '));
            }
        }

        let translatedCount = 0;
        let skippedCount = 0;
        let errors: string[] = [];

        for (let i = 0; i < textNodesToTranslate.length; i++) {
            const node = textNodesToTranslate[i];
            figma.ui.postMessage({ type: 'progressUpdate', payload: { processed: i, total: totalNodes } });
            console.log(` -> Processing text node ${i + 1}/${totalNodes}: ${node.name}`);

            try {
                // --- НАЧАЛО УДАЛЯЕМОГО БЛОКА IF/ELSE --- 
                // БОЛЬШЕ НЕ ПРОВЕРЯЕМ СТИЛИ ЗДЕСЬ - ВСЕГДА ОБРАБАТЫВАЕМ СЕГМЕНТЫ
                /*
                if (
                    typeof node.fontName === 'symbol' ||
                    typeof node.fontSize === 'symbol' ||
                    // ... другие проверки ...
                ) {
                */
                    // --- КОД ОБРАБОТКИ СЕГМЕНТОВ (ОСТАВЛЯЕМ ЕГО) ---
                    console.log(` -> Processing segments for node ${node.name} (always).`); // Обновим лог
                    const segments = node.getStyledTextSegments([
                        'fontName', 'fontSize', 'fontWeight', 'textDecoration', 'textCase',
                        'lineHeight', 'letterSpacing', 'fills', 'fillStyleId', 'listOptions',
                        'indentation', 'hyperlink', 'paragraphIndent', 'paragraphSpacing'
                    ]);
                    
                    let segmentErrors: string[] = [];
                    let skippedSegments = 0;
                    const originalFullText = node.characters; 

                    const segmentPromises = segments.map(async (segment, segmentIndex) => {
                        const originalSegmentText = segment.characters;
                        console.log(`  [Segment ${segmentIndex}] Original: '${originalSegmentText}' (len: ${originalSegmentText.length}, start: ${segment.start}, end: ${segment.end})`);
                        
                        const leadingSpaceMatch = originalSegmentText.match(/^( +)/);
                        const trailingSpaceMatch = originalSegmentText.match(/( +)$/);
                        const leadingSpace = leadingSpaceMatch ? leadingSpaceMatch[1] : '';
                        const trailingSpace = trailingSpaceMatch ? trailingSpaceMatch[1] : '';
                        const textToTranslate = originalSegmentText.trim();

                        if (!textToTranslate) {
                            console.log(`  [Segment ${segmentIndex}] Skipped (empty after trim).`);
                            return { index: segmentIndex, text: originalSegmentText, skipped: true };
                        }
                        try {
                            let translated: string;
                            let finalText: string | null;
                            // --- Проверка в Словаре (Концепты) ---
                            const libraryIdForCache = targetLibraryId !== null ? targetLibraryId : '__auto_cached__';
                            // Ищем понятие по исходному тексту и языку (если он известен и не 'auto')
                            // Используем textToTranslate как текст для поиска
                            // TODO: Определить sourceLang более надежно, если возможно (пока используем sourceLangForAPI, если он не auto)
                            const sourceLangForLookup = sourceLangForAPI !== 'auto' ? sourceLangForAPI : null;
                            let foundConcept: Awaited<ReturnType<typeof findConceptByText>> = null;
                            if (sourceLangForLookup) {
                                foundConcept = await findConceptByText(libraryIdForCache, sourceLangForLookup, textToTranslate);
                            }
                            
                            const translationFromDictionary = foundConcept?.translations[targetLang];

                            if (translationFromDictionary !== undefined && translationFromDictionary !== null) {
                                translated = translationFromDictionary;
                                console.log(`  [Segment ${segmentIndex}] Using dictionary concept translation: '${translated}' (Concept: ${foundConcept?.conceptUUID})`);
                                finalText = leadingSpace + translated + trailingSpace;
                            } else {
                                // --- API Call ---
                                console.log(`  [Segment ${segmentIndex}] Sending to API: '${textToTranslate}'`);
                                translated = await callTranslateAPI(textToTranslate, targetLang, sourceLangForAPI);

                                // (currency conversion will be applied after translation to avoid skipping/altering source context)

                                // Применяем Эвристику 1
                                finalText = restoreCaseIfOnlyCaseOrSpaceChanged(originalSegmentText, translated);

                                if (finalText === null) {
                                    // Используем перевод + восстанавливаем пробелы
                                    finalText = leadingSpace + translated + trailingSpace;
                                }

                                // Применяем Эвристику 2 (восстановление капитализации)
                                if (finalText !== null) {
                                    finalText = restoreCapitalization(originalSegmentText, finalText);
                                }

                                // Применяем Эвристику 3: Конвертация валют ПОСЛЕ перевода (без изменения входного запроса)
                                const finalTranslatedText = finalText !== null ? finalText : translated;
                                // Если пользователь отключил конвертер на UI, UI не будет отправлять refreshExchangeRates
                                // Но мы всё равно можем выполнять конвертацию; чтобы узнать флаг, UI должен передать его в payload.
                                // Пока используем поведение: если UI выключил конвертер, finalTranslatedText останется без изменений —
                                // это достигается тем, что UI не вызывает 'refreshExchangeRates' и не включает флаг. Чтобы сделать
                                // это полностью корректным, нужно передавать флаг useLiveRates в сообщение translateSingle/translateMulti.
                                const currencyConvertedAfter = await convertCurrenciesInText(finalTranslatedText, targetLang);
                                if (currencyConvertedAfter !== null) {
                                    console.log(`  [Segment ${segmentIndex}] Currency conversion applied to translated text: '${finalTranslatedText}' -> '${currencyConvertedAfter}'`);
                                    finalText = currencyConvertedAfter;
                                }

                                console.log(`  [Segment ${segmentIndex}] API Raw: '${translated}', Final after heuristics: '${finalText !== null ? finalText : translated}'`);
                                
                                // --- Сохранение/Обновление Понятия (только если не из словаря и результат не null) ---
                                if (finalText !== null) { 
                                    const sourceLangToSave = sourceLangForAPI !== 'auto' ? sourceLangForAPI : '';
                                    await addOrUpdateConcept(
                                        libraryIdForCache, 
                                        sourceLangToSave,
                                        textToTranslate,
                                        targetLang,
                                        finalText
                                    );
                                    console.log(`  [Segment ${segmentIndex}] Concept updated/created in library '${libraryIdForCache}'.`);
                                }
                            }

                            // <<< ЗАМЕНА ?? на тернарный оператор >>>
                            return { index: segmentIndex, text: finalText !== null ? finalText : originalSegmentText, skipped: false }; // Use original text if finalText ended up null (should be rare)
                        } catch (segmentError: any) {
                            // Улучшаем логирование ошибки сегмента
                            const segmentErrorMessage = segmentError instanceof Error ? segmentError.message : String(segmentError);
                            console.error(` -> Error translating segment ${segmentIndex} for node ${node.id}:`, segmentErrorMessage, segmentError); // Добавляем исходный объект ошибки в лог
                            segmentErrors.push(`Seg ${segmentIndex}: ${segmentErrorMessage}`);
                            console.log(`  [Segment ${segmentIndex}] Translation Error. Using original.`); 
                            return { index: segmentIndex, text: originalSegmentText, skipped: true }; 
                        }
                    });
                    
                    const settledSegments = await Promise.allSettled(segmentPromises);
                    
                    const finalTranslatedTextParts: string[] = [];
                    const resultsForRestorer: PromiseSettledResult<{ index: number; text: string; skipped: boolean; }>[] = [];

                    for (let k = 0; k < segments.length; k++) { // Используем k, т.к. i используется во внешнем цикле
                        const originalSegment = segments[k];
                        const result = settledSegments[k];
                        let segmentTextToAppend = '';

                        if (result.status === 'fulfilled') {
                            segmentTextToAppend = result.value.text;
                            if(result.value.skipped) skippedSegments++;
                            resultsForRestorer.push(result); 
                        } else {
                            segmentTextToAppend = originalSegment.characters;
                            segmentErrors.push(`Unexpected segment error for index ${k}`);
                            skippedSegments++;
                            resultsForRestorer.push(result); 
                            console.error(` -> Unexpected error processing segment promise ${k}:`, result.reason);
                        }
                        
                        // Добавляем текст сегмента
                        finalTranslatedTextParts.push(segmentTextToAppend);

                        // Добавляем промежутки
                        if (k < segments.length - 1) {
                            const gapStart = originalSegment.end;
                            const gapEnd = segments[k + 1].start;
                            if (gapStart < gapEnd) {
                                let gapString = originalFullText.substring(gapStart, gapEnd);
                                console.log(`  [Gap after segment ${k}] Found: '${gapString}', Codes: ${JSON.stringify(gapString.split('').map(c => c.charCodeAt(0)))}`);
                                finalTranslatedTextParts.push(gapString);
                            }
                        }
                    }
                    const fullTranslatedText = finalTranslatedTextParts.join('');
                    
                    if(segmentErrors.length > 0) {
                        errors.push(`Node ${node.name.substring(0,15)}: ${segmentErrors.join('; ')}`);
                    }

                    if (skippedSegments === segments.length && segments.length > 0) {
                        skippedCount++;
                        console.log(` -> All segments skipped or failed for node ${node.id}`);
                    } else {
                        console.log(` -> Applying translated text (len ${fullTranslatedText.length}).`);
                        node.characters = fullTranslatedText; 
                        
                        if(node.characters.length > 0) { 
                             try {
                                await restoreStylesForSegments(node, segments as unknown as readonly StyledTextSegment[], resultsForRestorer, fallbackMap);
                                translatedCount++; 
                             } catch(restoreError: any) {
                                 console.error(` -> Failed to restore styles for node ${node.id}:`, restoreError);
                                 errors.push(`Style restore error for ${node.name.substring(0,15)}: ${restoreError.message}`);
                             }
                        } else {
                            if(segments.length > 0) skippedCount++; 
                        }
                    }
                // --- КОНЕЦ УДАЛЯЕМОГО БЛОКА ELSE ---    
                /*
                } else {
                    // --- ЭТОТ КОД УДАЛЯЕМ --- 
                    const originalText = node.characters;
                    if (!originalText.trim()) {
                        skippedCount++;
                        continue; // continue внешнего цикла
                    }
                    console.log(` -> Node has single style. Translating.`);
                    const translatedText = await translateText(originalText, targetLang);
                    node.characters = translatedText;
                    translatedCount++;
                 }
                 */
                // --- КОНЕЦ УДАЛЯЕМОГО БЛОКА IF/ELSE --- 
            } catch (error: any) { 
                 const errorMsg = `Error processing node ${node.name.substring(0, 20)}: ${error.message}`;
                 console.error(errorMsg, error);
                 errors.push(errorMsg);
                 skippedCount++;
                 if (error.message.includes('HTTP error 429')) { errors.push('Rate limit likely exceeded. Stopping.'); break; } // Stop single mode on rate limit
            }
        }

        figma.ui.postMessage({ type: 'progressUpdate', payload: { processed: totalNodes, total: totalNodes } });

        let notifyMessage = '';
        let notifyOptions: NotificationOptions = {};
        if (translatedCount > 0) {
            notifyMessage = `Translated ${translatedCount} layer(s).`;
            if (skippedCount > 0) notifyMessage += ` Skipped ${skippedCount}.`;
        } else if (skippedCount > 0) {
            notifyMessage = `Skipped ${skippedCount} layer(s). ${errors.length > 0 ? errors[0] : 'Check console.'}`;
            notifyOptions = { error: true };
        } else {
             notifyMessage = 'No translatable text found in the selection.';
        }
        figma.notify(notifyMessage, notifyOptions);
        if (errors.length > 0) {
            figma.ui.postMessage({ type: 'translationError', error: errors.join('\n') });
        } else {
            figma.ui.postMessage({ type: 'translationComplete' });
        }

    } catch (error: any) {
        const errorMsg = `Translation failed: ${error.message || 'Unknown error'}`;
        console.error(errorMsg, error);
        figma.notify(errorMsg, { error: true });
        figma.ui.postMessage({ type: 'translationError', error: errorMsg });
    }
}

/**
 * Выполняет перевод для нескольких выбранных узлов, каждый на свой целевой язык из имени (/XX/).
 * @param nodes Массив информации о выбранных узлах (каждый должен иметь langCode как ЦЕЛЕВОЙ язык).
 * @param sourceLangForAPI Исходный язык для API (пока всегда 'auto' для multi).
 * @param targetLibraryId ID библиотеки для сохранения перевода (null для авто-кэша).
 */
export async function startMultiTranslation(
    nodes: SelectedNodeInfo[], 
    sourceLangForAPI: string = 'auto',
    targetLibraryId: string | null = null
): Promise<void> {
    console.log(`Starting multi translation for ${nodes.length} nodes. Save target: ${targetLibraryId !== null ? targetLibraryId : '__auto_cached__'}`);
    const totalMainNodes = nodes.length;
    let processedMainNodes = 0;
    let overallTranslated = 0;
    let overallSkipped = 0;
    let overallErrors: string[] = [];

    const allTextNodesMap = new Map<string, TextNode[]>();
    let allTextNodesFlat: TextNode[] = [];
    const validMainNodes: SceneNode[] = [];
    // Карта ID основного узла -> его целевой язык
    const nodeTargetLanguageMap = new Map<string, string>(); 

    // 1. Валидация и сбор информации
    for (const nodeInfo of nodes) {
        const baseNode = figma.getNodeById(nodeInfo.id);
        // Проверяем, что узел существует, может содержать потомков И у него есть код целевого языка
        if (!baseNode || !('children' in baseNode) || !nodeInfo.langCode) {
            overallSkipped++;
            overallErrors.push(`Skipping invalid node: ${nodeInfo.name} (not found, cannot contain text, or missing target language /XX/)`);
            continue;
        }
        validMainNodes.push(baseNode as SceneNode);
        // Запоминаем целевой язык для этого узла
        nodeTargetLanguageMap.set(nodeInfo.id, nodeInfo.langCode); 
    }

    if (validMainNodes.length === 0) {
        figma.notify('No valid nodes found for multi-translation (check names for /XX/ target language).' , { error: true });
        figma.ui.postMessage({ type: 'translationComplete' });
        return;
    }

    // 2. Поиск всех текстовых узлов и загрузка шрифтов
    try {
        for (const mainNode of validMainNodes) {
            const textNodes = findAllTextNodes([mainNode]);
            allTextNodesMap.set(mainNode.id, textNodes);
            allTextNodesFlat.push(...textNodes);
        }
        const totalTextNodes = allTextNodesFlat.length;
        if (totalTextNodes === 0) {
            figma.notify('No text layers found within the valid selection.');
            figma.ui.postMessage({ type: 'translationComplete' });
            return;
        }
        console.log(`Found ${totalTextNodes} total text nodes across ${validMainNodes.length} valid items.`);

        const uniqueFonts = collectUniqueFontsFromNodes(allTextNodesFlat);
        console.log(`Found ${uniqueFonts.length} unique fonts/styles to load for all items.`);
        let globalFallbackMap: Record<string, FontName> = {};
        if (uniqueFonts.length > 0) {
            const preload: PreloadFontsResult = await preloadFonts(uniqueFonts);
            globalFallbackMap = preload.fallbackMap || {};
            if (preload.failed.length > 0) {
                console.warn('[Translation][Multi] Some fonts are unavailable and have no fallback:', preload.failed.map(f => `${f.family} ${f.style}`).join(', '));
            }
        }
        
        figma.ui.postMessage({ type: 'multiProgressUpdate', payload: { mainProcessed: 0, mainTotal: totalMainNodes } });

        // 3. Перевод по каждому основному узлу
        for (const mainNode of validMainNodes) {
            const nodeInfo = nodes.find(n => n.id === mainNode.id);
            processedMainNodes++;
            // Получаем целевой язык, который мы сохранили ранее
            const targetLang = nodeTargetLanguageMap.get(mainNode.id); 
            if (!targetLang) continue; // Проверка на всякий случай
            
            const textNodesForThisItem = allTextNodesMap.get(mainNode.id) || [];
            console.log(`Processing main node ${processedMainNodes}/${totalMainNodes}: ${mainNode.name} (Target: ${targetLang})`);
            figma.ui.postMessage({ type: 'multiProgressUpdate', payload: { mainProcessed: processedMainNodes -1, mainTotal: totalMainNodes, currentNodeName: nodeInfo ? nodeInfo.name : undefined } });

            let itemTranslated = 0;
            let itemSkipped = 0;
            let itemErrors: string[] = [];

            for (const node of textNodesForThisItem) {
                 console.log(`  -> Processing sub-node ${node.name}`);
                 try {
                     console.log(`  -> Processing segments for node ${node.name} (always).`);
                     const segments = node.getStyledTextSegments([
                        'fontName', 'fontSize', 'fontWeight', 'textDecoration', 'textCase',
                        'lineHeight', 'letterSpacing', 'fills', 'fillStyleId', 'listOptions',
                        'indentation', 'hyperlink', 'paragraphIndent', 'paragraphSpacing'
                    ]);

                    let segmentErrors: string[] = [];
                    let skippedSegments = 0;
                    const originalFullText = node.characters;

                    const segmentPromises = segments.map(async (segment, segmentIndex) => {
                        const originalSegmentText = segment.characters;
                        console.log(`   [Segment ${segmentIndex}] Original: '${originalSegmentText}'`);
                        
                        const leadingSpaceMatch = originalSegmentText.match(/^( +)/);
                        const trailingSpaceMatch = originalSegmentText.match(/( +)$/);
                        const leadingSpace = leadingSpaceMatch ? leadingSpaceMatch[1] : '';
                        const trailingSpace = trailingSpaceMatch ? trailingSpaceMatch[1] : '';
                        const textToTranslate = originalSegmentText.trim();

                        if (!textToTranslate) {
                            console.log(`   [Segment ${segmentIndex}] Skipped (empty after trim).`);
                            return { index: segmentIndex, text: originalSegmentText, skipped: true };
                        }
                        try {
                            let translated: string;
                            let finalText: string | null;
                            // --- Проверка в Словаре (Концепты) ---
                            const libraryIdForCache = targetLibraryId !== null ? targetLibraryId : '__auto_cached__';
                            // Ищем понятие по исходному тексту и языку (если он известен и не 'auto')
                            // Используем textToTranslate как текст для поиска
                            // TODO: Определить sourceLang более надежно, если возможно (пока используем sourceLangForAPI, если он не auto)
                            const sourceLangForLookup = sourceLangForAPI !== 'auto' ? sourceLangForAPI : null;
                            let foundConcept: Awaited<ReturnType<typeof findConceptByText>> = null;
                            if (sourceLangForLookup) {
                                foundConcept = await findConceptByText(libraryIdForCache, sourceLangForLookup, textToTranslate);
                            }
                            
                            const translationFromDictionary = foundConcept?.translations[targetLang];

                            if (translationFromDictionary !== undefined && translationFromDictionary !== null) {
                                translated = translationFromDictionary;
                                console.log(`   [Multi][Segment ${segmentIndex}] Using dictionary concept translation: '${translated}' (Concept: ${foundConcept?.conceptUUID})`);
                                finalText = leadingSpace + translated + trailingSpace;
                            } else {
                                // --- API Call ---
                                console.log(`   [Multi][Segment ${segmentIndex}] Sending to API: '${textToTranslate}' (Target: ${targetLang})`);
                                translated = await callTranslateAPI(textToTranslate, targetLang, sourceLangForAPI);

                                // (currency conversion will be applied after translation to avoid changing source query/context)

                                // Эвристики
                                finalText = restoreCaseIfOnlyCaseOrSpaceChanged(originalSegmentText, translated);
                                if (finalText === null) {
                                    finalText = leadingSpace + translated + trailingSpace;
                                }

                                // <<< ЗАМЕНА ?? на тернарный оператор >>>
                                if (finalText !== null) {
                                    finalText = restoreCapitalization(originalSegmentText, finalText);
                                }

                                console.log(`   [Multi][Segment ${segmentIndex}] API Raw: '${translated}', Final after heuristics: '${finalText !== null ? finalText : translated}'`);
                                
                                // --- Сохранение/Обновление Понятия (только если не из словаря и результат не null) ---
                                if (finalText !== null) { 
                                    const sourceLangToSave = sourceLangForAPI !== 'auto' ? sourceLangForAPI : '';
                                    await addOrUpdateConcept(
                                        libraryIdForCache, 
                                        sourceLangToSave,
                                        textToTranslate,
                                        targetLang,
                                        finalText
                                    );
                                    console.log(`   [Multi][Segment ${segmentIndex}] Concept updated/created in library '${libraryIdForCache}'.`);
                                }
                            }

                            // <<< ЗАМЕНА ?? на тернарный оператор >>>
                            return { index: segmentIndex, text: finalText !== null ? finalText : originalSegmentText, skipped: false }; // Use original text if finalText ended up null
                        } catch (segmentError: any) {
                            // Улучшаем логирование ошибки сегмента
                            const segmentErrorMessage = segmentError instanceof Error ? segmentError.message : String(segmentError);
                            console.error(`    -> Error translating segment ${segmentIndex} for node ${node.id}:`, segmentErrorMessage, segmentError); // Добавляем исходный объект ошибки в лог
                            segmentErrors.push(`Seg ${segmentIndex}: ${segmentErrorMessage}`);
                            console.log(`   [Segment ${segmentIndex}] Translation Error. Using original.`);
                            return { index: segmentIndex, text: originalSegmentText, skipped: true };
                        }
                    });

                    const settledSegments = await Promise.allSettled(segmentPromises);
                    const finalTranslatedTextParts: string[] = [];
                    const resultsForRestorer: PromiseSettledResult<{ index: number; text: string; skipped: boolean; }>[] = [];

                    for (let k = 0; k < segments.length; k++) {
                         const originalSegment = segments[k];
                         const result = settledSegments[k];
                         let segmentTextToAppend = '';

                         if (result.status === 'fulfilled') {
                            segmentTextToAppend = result.value.text;
                            if(result.value.skipped) skippedSegments++;
                            resultsForRestorer.push(result);
                         } else {
                             segmentTextToAppend = originalSegment.characters;
                             segmentErrors.push(`Unexpected segment error for index ${k}`);
                             skippedSegments++;
                             resultsForRestorer.push(result);
                             console.error(`    -> Unexpected error processing segment promise ${k}:`, result.reason);
                         }
                         finalTranslatedTextParts.push(segmentTextToAppend);

                         // Промежутки
                        if (k < segments.length - 1) {
                            const gapStart = originalSegment.end;
                            const gapEnd = segments[k + 1].start;
                            if (gapStart < gapEnd) {
                                let gapString = originalFullText.substring(gapStart, gapEnd);
                                finalTranslatedTextParts.push(gapString);
                            }
                        }
                    }
                    const fullTranslatedText = finalTranslatedTextParts.join('');

                    if (segmentErrors.length > 0) {
                        itemErrors.push(`Sub-node ${node.name.substring(0,10)}: ${segmentErrors.join('; ')}`);
                    }

                    if (skippedSegments === segments.length && segments.length > 0) {
                        itemSkipped++;
                    } else {
                        console.log(`  -> Applying translated text (len ${fullTranslatedText.length}).`);
                        node.characters = fullTranslatedText;

                        if(node.characters.length > 0) { 
                             try {
                                 await restoreStylesForSegments(node, segments as unknown as readonly StyledTextSegment[], resultsForRestorer, globalFallbackMap);
                                 itemTranslated++;
                             } catch(restoreError: any) {
                                 console.error(`    -> Failed to restore styles for node ${node.id}:`, restoreError);
                                 itemErrors.push(`Style restore error for ${node.name.substring(0,10)}: ${restoreError.message}`);
                             }
                        } else {
                             if(segments.length > 0) itemSkipped++;
                        }
                    }

                 } catch (error: any) {
                    const errorMsg = `Error processing sub-node ${node.name.substring(0, 15)}: ${error.message}`;
                    console.error(errorMsg, error);
                    itemErrors.push(errorMsg);
                    itemSkipped++;
                    if (error.message.includes('HTTP error 429')) { 
                        itemErrors.push('Rate limit likely exceeded. Stopping this item.'); 
                        break;
                    } 
                 }
            }
            
            overallTranslated += itemTranslated;
            overallSkipped += itemSkipped;
            if (itemErrors.length > 0) {
                overallErrors.push(`Item ${mainNode.name.substring(0,15)}: ${itemErrors.join('\n  ')}`);
            }
            
            figma.ui.postMessage({ type: 'multiProgressUpdate', payload: { mainProcessed: processedMainNodes, mainTotal: totalMainNodes } });
        }

        // 4. Финальное уведомление
        let notifyMessage = '';
        let notifyOptions: NotificationOptions = {};
        if (overallTranslated > 0) {
            notifyMessage = `Multi-translated ${overallTranslated} sub-layer(s) across ${processedMainNodes} item(s).`;
            if (overallSkipped > 0) notifyMessage += ` Skipped ${overallSkipped} sub-layer(s).`;
        } else if (overallSkipped > 0) {
            notifyMessage = `Multi-skipped ${overallSkipped} sub-layer(s). ${overallErrors.length > 0 ? 'Errors occurred.' : 'Check console.'}`;
            notifyOptions = { error: true };
        } else {
             notifyMessage = 'No translatable text found in the selection.';
        }
        figma.notify(notifyMessage, notifyOptions);
        if (overallErrors.length > 0) {
            figma.ui.postMessage({ type: 'translationError', error: overallErrors.join('\n-----\n') });
        } else {
            figma.ui.postMessage({ type: 'translationComplete' });
        }

    } catch (error: any) {
        const errorMsg = `Multi-translation failed: ${error.message || 'Unknown error'}`;
        console.error(errorMsg, error);
        figma.notify(errorMsg, { error: true });
        figma.ui.postMessage({ type: 'translationError', error: errorMsg });
    }
}

// --- Функция determineTargetLang больше не нужна --- 
/*
function determineTargetLang(sourceLang: string): string {
  const lowerSourceLang = sourceLang.toLowerCase();
  if (lowerSourceLang === 'ru') {
    return 'en';
  }
  return 'en'; 
}
*/ 