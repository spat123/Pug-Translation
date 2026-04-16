/// <reference types="@figma/plugin-typings" />
import { analyzeSelection, sendUIState, SelectionState } from './selection-handler';
import { startSingleTranslation, startMultiTranslation, DEV_API_CHOICE } from './translation-manager';
import { TRANSLATOR_UI_SIZE } from './ui-sizes';
import {
    ensureStorageIsRead, getLibraryIds, getKeysForLibrary, getLanguagesForLibrary, 
    getTranslationsByKey, addKeyToLibrary, deleteKeyFromLibrary, updateTranslation, 
    addLanguageToLibrary, deleteLibrary, addLibrary, getLibraryNameInternal, deleteLanguageFromLibrary, // <<< Добавляем addLibrary, getLibraryNameInternal и deleteLanguageFromLibrary
    getLibraryMetadata,
    // <<< ДОБАВЛЯЕМ импорты для концептов >>>
    getConceptsForLibrary, 
    updateTranslationInConcept,
    deleteConcept,
    addOrUpdateConcept, // Для создания пустого понятия
    ensureConceptDataIsRead
} from './dictionary-storage';

const AUTO_CACHED_LIBRARY_ROW = { id: '__auto_cached__', name: 'Auto-Cached' } as const;

function excludeReservedLibraryIds(ids: readonly string[]): string[] {
    return ids.filter(id => id !== '__auto_cached__' && id !== '_library_names_');
}

function excludeAutoCachedId(ids: readonly string[]): string[] {
    return ids.filter(id => id !== '__auto_cached__');
}

async function resolveLibraryDisplayNameByInternalLookup(id: string): Promise<string> {
    const name = await getLibraryNameInternal(id);
    if (!name) {
        console.warn(`[Code] Name not found for ID ${id}, using ID as fallback.`);
    }
    return name || id;
}

async function buildSortedLibraryRowsWithInternalNames(ids: string[]): Promise<{ id: string; name: string }[]> {
    const rows = await Promise.all(
        ids.map(async id => ({ id, name: await resolveLibraryDisplayNameByInternalLookup(id) }))
    );
    rows.sort((a, b) => a.name.localeCompare(b.name));
    return rows;
}

async function buildSortedLibraryRowsWithMetadata(ids: string[]): Promise<{ id: string; name: string }[]> {
    const rows = await Promise.all(
        ids.map(async id => ({ id, name: (await getLibraryMetadata(id))?.name || id }))
    );
    rows.sort((a, b) => a.name.localeCompare(b.name));
    return rows;
}

async function computeSuggestedTargetLang(selectionInfo: SelectionState): Promise<string> {
    let targetLang = 'en';
    let savedLang: string | undefined;
    try {
        savedLang = await figma.clientStorage.getAsync('lastTargetLanguage');
        if (savedLang) {
            targetLang = savedLang;
        }
    } catch (e) {
        console.error('[Code] Error getting saved language:', e);
    }
    if (!savedLang && selectionInfo.mode === 'single' && selectionInfo.nodes[0]?.langCode) {
        const nodeLang = selectionInfo.nodes[0].langCode.toLowerCase();
        if (nodeLang === 'ru') targetLang = 'en';
        else if (nodeLang === 'en') targetLang = 'ru';
        console.log(`[Code] Single selection with lang '${nodeLang}', suggesting UI target: ${targetLang}`);
    }
    return targetLang;
}

async function deliverSelectionStateToUI(): Promise<void> {
    const selectionInfo = await analyzeSelection(figma.currentPage.selection);
    const targetLang = await computeSuggestedTargetLang(selectionInfo);
    sendUIState(selectionInfo, targetLang, DEV_API_CHOICE);
}

// Показываем UI. Figma загрузит HTML из `manifest.json` -> "ui"
// и этот HTML загрузит соответствующий JS (`ui.js`)
// <<< Используем константу размера >>>
figma.showUI(__html__, { width: TRANSLATOR_UI_SIZE.width, height: TRANSLATOR_UI_SIZE.height });
// Пока оставляем __html__, т.к. esbuild напрямую его не подставляет, но Figma использует manifest

// --- Основная логика плагина ---

// Сохраняем ID текущего таймера автоанализа
let selectionAnalysisTimer: number | null = null;
const ANALYSIS_DELAY = 300; // мс

const analyzeAndSendState = () => {
    if (selectionAnalysisTimer) {
        clearTimeout(selectionAnalysisTimer);
    }
    selectionAnalysisTimer = setTimeout(async () => {
        console.log('[Code] Analyzing selection after delay...');
        await deliverSelectionStateToUI();
        selectionAnalysisTimer = null;
    }, ANALYSIS_DELAY);
};

const analyzeAndSendStateNow = async () => {
    if (selectionAnalysisTimer) {
        clearTimeout(selectionAnalysisTimer);
        selectionAnalysisTimer = null;
    }
    console.log('[Code] Analyzing selection immediately...');
    await deliverSelectionStateToUI();
};

// --- Обработчики сообщений и событий ---

// <<< ИСПОЛЬЗУЕМ analyzeAndSendState (с задержкой) >>>
figma.on('selectionchange', analyzeAndSendState);

// Обработчик сообщений от UI
figma.ui.onmessage = async (msg: { type: string, payload?: any }) => {
    console.log("[Code] Received message:", msg.type, msg.payload);
    switch (msg.type) {
        case 'uiReady':
            // <<< ДОБАВЛЯЕМ ЗАДЕРЖКУ перед доступом к clientStorage >>>
            setTimeout(async () => {
                console.log("[Code] Handling uiReady after delay...");
            // <<< ВЫЗЫВАЕМ analyzeAndSendStateNow (БЕЗ задержки) >>>
            await analyzeAndSendStateNow(); 
                
                // Загружаем последний язык перевода (остается для основного вида)
            try {
                const lastLang = await figma.clientStorage.getAsync('lastTargetLanguage');
                if (lastLang) {
                        console.log("[Code] Found last saved language:", lastLang);
                    } else {
                        console.log("[Code] No saved language found.");
                }
                    // <<< УДАЛЯЕМ отправку getLastSelectedLibrary отсюда, UI запросит сам >>>
                    // figma.ui.postMessage({ type: 'getLastSelectedLibrary' });
                    // console.log("[Code] Sent request for last selected library.");
            } catch (e) {
                console.error("[Code] Error during uiReady storage operations:", e);
            }
            }, 100); // Задержка 100 мс
            break;

        case 'refreshExchangeRates':
            console.log('[Code] Received request to refresh exchange rates from UI');
            try {
                const ratesModule = await import('./exchange-rates');
                await ratesModule.refreshRates();
                figma.ui.postMessage({ type: 'exchangeRatesRefreshed', payload: { success: true } });
                console.log('[Code] Exchange rates refreshed successfully');
            } catch (e) {
                console.error('[Code] Failed to refresh exchange rates:', e);
                figma.ui.postMessage({ type: 'exchangeRatesRefreshed', payload: { success: false, error: String(e) } });
            }
            break;

        case 'saveLastLanguage':
            // <<< Сохраняем язык перевода >>>
            if (msg.payload && msg.payload.payload) { // Проверяем вложенный payload
                try {
                    await figma.clientStorage.setAsync('lastTargetLanguage', msg.payload.payload);
                    console.log(`[Code] Saved last language: ${msg.payload.payload}`);
                } catch (e) {
                    console.error("Error saving last language:", e);
                }
            }
            break;

        case 'getLastActiveLibraryId':
            // <<< ИЗВЛЕКАЕМ requestId >>>
            const reqIdLastActive = (msg as any).requestId;
            // <<< ИСПРАВЛЕНО: Проверяем key напрямую в msg, используя type assertion >>>
            const lastActiveKey = (msg as any).key; // Используем type assertion
            if (lastActiveKey) {
                try {
                    const lastId = await figma.clientStorage.getAsync(lastActiveKey);
                    console.log(`[Code] Retrieved value for key ${lastActiveKey}:`, lastId);
                    // <<< Отправляем ответ С requestId >>>
                    figma.ui.postMessage({ type: 'lastActiveLibraryIdResponse', value: lastId, requestId: reqIdLastActive });
                } catch (e) {
                    console.error(`[Code] Error getting clientStorage key ${lastActiveKey}:`, e);
                    // <<< Отправляем ошибку С requestId >>>
                    figma.ui.postMessage({ type: 'lastActiveLibraryIdResponse', value: null, error: 'Failed to read setting', requestId: reqIdLastActive });
                }
            } else {
                console.error('[Code] Missing key in getLastActiveLibraryId message');
                // <<< Отправляем ошибку С requestId, если он был >>>
                figma.ui.postMessage({ type: 'lastActiveLibraryIdResponse', value: null, error: 'Missing key in request', requestId: reqIdLastActive });
            }
            break;

        // <<< НОВЫЙ ОБРАБОТЧИК: Сохранение последнего активного ID библиотеки словаря >>>
        case 'saveLastActiveLibraryId':
             // <<< ИСПРАВЛЕНО: Проверяем key и value напрямую в msg, используя type assertion >>>
             const saveKey = (msg as any).key;
             const saveValue = (msg as any).value;
             if (saveKey && saveValue !== undefined) { 
                try {
                    await figma.clientStorage.setAsync(saveKey, saveValue);
                    console.log(`[Code] Saved value for key ${saveKey}:`, saveValue);
                    // Подтверждение не отправляем, чтобы не засорять консоль
                } catch (e) {
                    console.error(`[Code] Error setting clientStorage key ${saveKey}:`, e);
                    // Можно отправить ошибку в UI, если это критично
                }
            } else {
                console.error('[Code] Missing key or value in saveLastActiveLibraryId message');
            }
            break;

        case 'translateSingle':
            // <<< Извлекаем payload напрямую ИСПРАВЛЕНО >>>
            const singlePayload = msg.payload; 
            if (singlePayload && singlePayload.nodeInfo && singlePayload.targetLang) {
                // Передаем sourceLang из UI, если он есть (для MyMemory)
                const sourceLangAPI = singlePayload.sourceLang || 'auto'; 
                // <<< Извлекаем targetLibraryId и флаг useLiveRates >>>
                const targetLibId = singlePayload.targetLibraryId || null; // Получаем ID или null
                const useLiveRatesFlag = (singlePayload as any).useLiveRates;
                // Передаём флаг в startSingleTranslation через clientStorage или отдельный параметр (пока через clientStorage)
                try {
                    await figma.clientStorage.setAsync('useLiveRates', !!useLiveRatesFlag);
                } catch (e) {
                    console.error('[Code] Failed to persist useLiveRates flag:', e);
                }
                await startSingleTranslation(singlePayload.nodeInfo, singlePayload.targetLang, sourceLangAPI, targetLibId);
            } else {
                console.error("[Code] Invalid payload for translateSingle:", msg.payload);
                figma.notify("Internal error: Invalid data for single translation.", { error: true });
            }
            break;

        case 'translateMulti':
            // <<< Извлекаем payload напрямую ИСПРАВЛЕНО >>>
            const multiPayload = msg.payload; 
            if (multiPayload && multiPayload.nodes) {
                // Для multi-перевода sourceLang пока всегда 'auto', т.к. UI не дает его выбрать
                // <<< Извлекаем targetLibraryId и useLiveRates flag >>>
                const targetLibId = multiPayload.targetLibraryId || null; // Получаем ID или null
                const useLiveRatesFlagMulti = (multiPayload as any).useLiveRates;
                try {
                    await figma.clientStorage.setAsync('useLiveRates', !!useLiveRatesFlagMulti);
                } catch (e) {
                    console.error('[Code] Failed to persist useLiveRates flag (multi):', e);
                }
                await startMultiTranslation(multiPayload.nodes, 'auto', targetLibId); 
            } else {
                console.error("[Code] Invalid payload for translateMulti:", msg.payload);
                figma.notify("Internal error: Invalid data for multi translation.", { error: true });
            }
            break;
            
        // --- НОВЫЕ ОБРАБОТЧИКИ ДЛЯ СЛОВАРЯ (в code.ts) ---
        case 'getLibraryList':
            try {
                console.log('[Code] Received getLibraryList');
                await ensureStorageIsRead();
                const ids = await getLibraryIds();
                const existingLibraries = await buildSortedLibraryRowsWithInternalNames(excludeReservedLibraryIds(ids));
                const libraryListPayload = [AUTO_CACHED_LIBRARY_ROW, ...existingLibraries];
                figma.ui.postMessage({ type: 'libraryListUpdate', payload: libraryListPayload });
                console.log('[Code] Sent libraryListUpdate:', libraryListPayload);
            } catch (error: any) {
                console.error('[Code] Error getting library list:', error);
                figma.ui.postMessage({ type: 'dictionaryError', payload: 'Failed to load library list.' });
            }
            break;
            
        case 'getLibraryData':
            // <<< ЛОГИРУЕМ ПОЛУЧЕННОЕ СООБЩЕНИЕ СРАЗУ >>>
            console.log(`[Code] Raw getLibraryData message received:`, msg);
            // <<< ИСПРАВЛЕНИЕ: Проверяем msg.libraryId напрямую, используя проверку наличия свойства >>>
            if (!(msg as any).libraryId) { // Используем type assertion
                console.error('[Code] Invalid message for getLibraryData (missing libraryId): ', msg);
                figma.ui.postMessage({ type: 'dictionaryError', payload: 'Missing library ID in message.' });
                break;
            }
            // <<< ИСПРАВЛЕНИЕ: Получаем libraryId напрямую из msg >>>
            const libraryId = (msg as any).libraryId; // Используем type assertion
            try {
                console.log(`[Code] Processing getLibraryData for ${libraryId}`);
                await ensureStorageIsRead(); // Убедимся что хранилище прочитано
                
                const keys = await getKeysForLibrary(libraryId);
                const langs = await getLanguagesForLibrary(libraryId);
                
                // Собираем данные для таблицы
                const tableData = [];
                for (const key of keys) {
                    const translations = await getTranslationsByKey(libraryId, key);
                    tableData.push({
                        key: key,
                        translations: translations || {},
                            });
                        }
                // Сортируем по ключу
                tableData.sort((a, b) => a.key.localeCompare(b.key));
                
                const libraryDataPayload = { libraryId, keys, langs, tableData };
                figma.ui.postMessage({ type: 'libraryDataUpdate', payload: libraryDataPayload });
                console.log(`[Code] Sent libraryDataUpdate for ${libraryId}`);

            } catch (error: any) {
                console.error(`[Code] Error getting data for library ${libraryId}:`, error);
                figma.ui.postMessage({ type: 'dictionaryError', payload: `Failed to load data for library ${libraryId}.` });
            }
            break;

        // <<< НОВЫЙ ОБРАБОТЧИК: Изменение размера UI >>>
        case 'resizeUI':
            if (msg.payload && typeof msg.payload.width === 'number' && typeof msg.payload.height === 'number') {
                console.log(`[Code] Resizing UI to ${msg.payload.width}x${msg.payload.height}`);
                try {
                    figma.ui.resize(msg.payload.width, msg.payload.height);
                } catch (e) {
                    console.error("[Code] Error resizing UI:", e);
                    // Уведомлять пользователя не обязательно, может быть временная проблема
                }
            } else {
                console.error("[Code] Invalid payload for resizeUI:", msg.payload);
            }
            break;

        case 'addDictionaryKey':
            // <<< ИСПРАВЛЕНИЕ: Достаем libraryId и key НАПРЯМУЮ из msg >>>
            const addKeyLibraryId = (msg as any).libraryId; // Используем type assertion
            const keyToAdd = (msg as any).key; // Используем type assertion

            if (addKeyLibraryId && keyToAdd) {
                // const { libraryId, key } = msg.payload; // <<< СТАРЫЙ НЕПРАВИЛЬНЫЙ КОД
                console.log(`[Code] Handling addDictionaryKey: "${keyToAdd}" to library ${addKeyLibraryId}`);
                try {
                    await ensureStorageIsRead();
                    const success = await addKeyToLibrary(addKeyLibraryId, keyToAdd);
                    if (success) {
                        console.log('[Code] Key added successfully.');
                        // Отправляем обновленные данные
                        await sendLibraryData(addKeyLibraryId); 
                    } else {
                         console.warn('[Code] Failed to add key (maybe exists?).');
                        figma.notify('Failed to add key. It might already exist.', { error: true });
                    }
                } catch (error: any) {
                    console.error('[Code] Error adding dictionary key:', error);
                    figma.notify('Error adding key: ' + error.message, { error: true });
                }
            } else {
                 console.error('[Code] Invalid payload for addDictionaryKey:', msg);
                 figma.notify("Internal error: Invalid data for adding key.", { error: true });
            }
            break;
            
        case 'deleteDictionaryKey':
            // <<< ИСПРАВЛЕНИЕ: Достаем libraryId и key НАПРЯМУЮ из msg >>>
            const deleteKeyLibraryId = (msg as any).libraryId;
            const keyToDelete = (msg as any).key;

            if (deleteKeyLibraryId && keyToDelete) {
                 // const { libraryId, key } = msg.payload; // <<< СТАРЫЙ НЕПРАВИЛЬНЫЙ КОД
                 console.log(`[Code] Handling deleteDictionaryKey: "${keyToDelete}" from library ${deleteKeyLibraryId}`);
                 try {
                    await ensureStorageIsRead();
                    const success = await deleteKeyFromLibrary(deleteKeyLibraryId, keyToDelete);
                    if (success) {
                         console.log('[Code] Key deleted successfully.');
                         // Отправляем обновленные данные
                         await sendLibraryData(deleteKeyLibraryId);
                    } else {
                         console.warn('[Code] Failed to delete key (maybe not found?).');
                         figma.notify('Failed to delete key.', { error: true });
                    }
                 } catch (error: any) {
                     console.error('[Code] Error deleting dictionary key:', error);
                     figma.notify('Error deleting key: ' + error.message, { error: true });
                 }
            } else {
                 console.error('[Code] Invalid payload for deleteDictionaryKey:', msg);
                 figma.notify("Internal error: Invalid data for deleting key.", { error: true });
            }
            break;

        case 'addDictionaryLanguage': {
            // Извлекаем данные напрямую из msg
            const libraryId = (msg as any).libraryId;
            const langCode = (msg as any).langCode;

            if (libraryId && langCode) {
                console.log(`[Code] Handling addDictionaryLanguage: Lang=${langCode} to Lib=${libraryId}`);
                try {
                    const success = await addLanguageToLibrary(libraryId, langCode);
                    if (success) {
                        console.log(`[Code] Language ${langCode} added to metadata for ${libraryId}. Refetching data...`);

                        // Перезапрашиваем данные ПОСЛЕ успешного добавления
                        const updatedLangs = await getLanguagesForLibrary(libraryId);
                        const updatedConcepts = await getConceptsForLibrary(libraryId);

                        // Отправляем ОБНОВЛЕННЫЕ данные в UI
                        console.log(`[Code] Sending updated languages: [${updatedLangs.join(', ')}]`);
                        figma.ui.postMessage({
                            type: 'dictionaryLanguagesResponse',
                            libraryId: libraryId,
                            languages: updatedLangs
                        });

                        console.log(`[Code] Sending updated concepts: ${Object.keys(updatedConcepts || {}).length} entries`);
                        figma.ui.postMessage({
                            type: 'dictionaryConceptsResponse',
                            libraryId: libraryId,
                            concepts: updatedConcepts
                        });

                        // Также отправляем сообщение об успешном обновлении
                        figma.ui.postMessage({ 
                            type: 'dictionaryUpdateResponse', 
                            success: true 
                        });
                    } else {
                        console.warn(`[Code] Failed to add language (maybe exists or metadata missing?).`);
                        // Отправляем сообщение об ошибке/неудаче в UI
                        figma.ui.postMessage({ 
                            type: 'dictionaryUpdateResponse', 
                            success: false, 
                            error: 'Failed to add language column' 
                        });
                    }
                } catch (e: any) {
                    console.error(`[Code] Error adding language ${langCode} to library ${libraryId}:`, e);
                    figma.ui.postMessage({ 
                        type: 'dictionaryError', 
                        payload: { error: 'Error adding language column: ' + e.message } 
                    });
                }
            } else {
                // Логируем весь msg для отладки
                console.error('[Code] Invalid data in addDictionaryLanguage message:', msg);
                figma.ui.postMessage({ 
                    type: 'dictionaryError', 
                    payload: { error: 'Internal error adding language column.' } 
                });
            }
            break;
        }

        case 'updateDictionaryTranslation':
            // <<< Извлекаем данные напрямую из msg >>>
            const updateLibId = (msg as any).libraryId;
            const updateKey = (msg as any).key;
            const updateLangCode = (msg as any).langCode;
            // <<< Используем имя поля 'translation' как в DictionaryView.tsx >>>
            const updateValue = (msg as any).translation; 

            if (updateLibId && updateKey && updateLangCode && typeof updateValue === 'string') {
                 console.log(`[Code] Handling updateDictionaryTranslation: Lib=${updateLibId}, Key="${updateKey}", Lang=${updateLangCode}, Value="${updateValue}"`);
                try {
                    await ensureStorageIsRead();
                    await updateTranslation(updateLibId, updateKey, updateLangCode, updateValue);
                    console.log('[Code] Translation updated successfully.');
                    // Отправляем обновленные данные
                    await sendLibraryData(updateLibId);
                } catch (error: any) {
                    console.error('[Code] Error updating dictionary translation:', error);
                    figma.notify('Error updating translation: ' + error.message, { error: true });
                }
            } else {
                 console.error('[Code] Invalid payload for updateDictionaryTranslation:', msg);
                 figma.notify("Internal error: Invalid data for updating translation.", { error: true });
            }
            break;

        // <<< ДОБАВЛЯЕМ ОБРАБОТЧИК для updateLibraryList >>>
        case 'updateLibraryList': { // <<< Добавляем фигурные скобки для создания блока
            // TODO: Реализовать сохранение списка библиотек (удаление/переименование)
            // Сейчас просто логируем для примера
            // <<< ИСПРАВЛЕНИЕ ЛИНТЕРА (попытка 3): Убираем явную проверку, полагаемся на структуру >>>
             const librariesToUpdate = (msg as any).libraries;
             // Добавим проверку уже ПОСЛЕ извлечения, чтобы не конфликтовать с линтером
             if (!Array.isArray(librariesToUpdate)) { 
                  console.error('[Code] Invalid payload for updateLibraryList (libraries is not an array):', msg);
                  break; // Выходим, если данные некорректны
             }
             console.log("[Code] Received request to update library list (TODO: implement saving):");
             console.log(librariesToUpdate);
             // После реального сохранения нужно будет отправить обратно 'libraryListUpdate'
             // Пока просто переотправим то, что пришло, для обновления UI в сайдбаре
             figma.ui.postMessage({ type: 'libraryListUpdate', payload: librariesToUpdate });
             break;
        }

        // <<< ДОБАВЛЯЕМ ОБРАБОТЧИК УДАЛЕНИЯ БИБЛИОТЕКИ >>>
        case 'deleteLibrary': {
             const libraryIdToDelete = (msg as any).libraryId;
             if (libraryIdToDelete) {
                  console.log(`[Code] Handling deleteLibrary: ${libraryIdToDelete}`);
                 try {
                     await ensureStorageIsRead();
                     const success = await deleteLibrary(libraryIdToDelete); // <<< Вызываем новую функцию
                     if (success) {
                         console.log('[Code] Library deleted successfully.');
                         const ids = await getLibraryIds();
                         const rows = await buildSortedLibraryRowsWithInternalNames(excludeReservedLibraryIds(ids));
                         figma.ui.postMessage({ type: 'libraryListUpdate', payload: [AUTO_CACHED_LIBRARY_ROW, ...rows] });
                     } else {
                         console.warn('[Code] Failed to delete library (maybe not found or protected?).');
                         figma.notify('Failed to delete library.', { error: true });
                     }
                 } catch (error: any) {
                      console.error('[Code] Error deleting library:', error);
                      figma.notify('Error deleting library: ' + error.message, { error: true });
                 }
             } else {
                  console.error('[Code] Invalid payload for deleteLibrary:', msg);
                  figma.notify("Internal error: Invalid data for deleting library.", { error: true });
             }
             break;
        }

        // <<< НОВЫЙ ОБРАБОТЧИК для получения простого списка библиотек (для селекта в UI) >>>
        case 'getLibraryListSimple': {
            try {
                console.log("[Code] Received getLibraryListSimple");
                 const ids = await getLibraryIds();
                // <<< ИЗМЕНЕНИЕ: Получаем метаданные и формируем список >>>
                const libraryListPromises = ids.map(async (id) => {
                    const metadata = await getLibraryMetadata(id);
                    return {
                        id,
                        // Если имя не найдено в метаданных, используем ID
                        name: metadata?.name || id 
                    };
                });
                let simpleLibraryList = await Promise.all(libraryListPromises);
                // <<< Сортируем по имени >>>
                simpleLibraryList.sort((a, b) => a.name.localeCompare(b.name)); 

                figma.ui.postMessage({ type: 'libraryListSimpleUpdate', payload: simpleLibraryList });
                console.log("[Code] Sent libraryListSimpleUpdate:", simpleLibraryList);
            } catch (error) {
                console.error("[Code] Error getting simple library list:", error);
                // Отправляем пустой список или сообщение об ошибке?
                figma.ui.postMessage({ type: 'libraryListSimpleUpdate', payload: [] }); 
             }
             break;
        }

        // <<< ДОБАВЛЯЕМ ОБРАБОТЧИК ДОБАВЛЕНИЯ БИБЛИОТЕКИ >>>
        case 'addLibrary': {
            const libraryName = (msg as any).name; // <<< Используем type assertion
            if (libraryName) {
                console.log(`[Code] Handling addLibrary with name: \"${libraryName}\"`);
                try {
                    const newLibraryId = await addLibrary(libraryName);
                    if (newLibraryId) {
                        console.log(`[Code] Library added successfully with ID: ${newLibraryId}.`);
                        const ids = await getLibraryIds();
                        const libraries = await buildSortedLibraryRowsWithMetadata(excludeReservedLibraryIds(ids));
                        figma.ui.postMessage({ type: 'dictionaryLibrariesResponse', libraries });
                        figma.ui.postMessage({ type: 'libraryListSimpleUpdate', payload: libraries });
                    } else {
                        console.warn('[Code] Failed to add library (maybe name exists?).');
                        figma.notify('Failed to add library. A library with this name might already exist.', { error: true });
                    }
                } catch (error: any) {
                    console.error('[Code] Error adding library:', error);
                    figma.notify('Error adding library: ' + error.message, { error: true });
                }
            } else {
                 console.error('[Code] Invalid payload for addLibrary (missing name):', msg);
            }
            break;
        }

        // <<< ДОБАВЛЯЕМ ОБРАБОТЧИК ДЛЯ getDictionaryLibraries >>>
        case 'getDictionaryLibraries': {
            console.log(`[Code] Received getDictionaryLibraries request.`);
            // <<< ИЗВЛЕКАЕМ requestId >>>
            const requestId = (msg as any).requestId;
            try {
                // <<< Получаем ID "обычных" библиотек из метаданных >>>
                const normalLibraryIds = await getLibraryIds();
                const libraries = await buildSortedLibraryRowsWithMetadata(excludeAutoCachedId(normalLibraryIds));

                await ensureConceptDataIsRead();
                let finalLibraryList = libraries;
                const autoCachedConcepts = await getConceptsForLibrary('__auto_cached__');
                if (autoCachedConcepts !== null && typeof autoCachedConcepts === 'object') {
                    console.log('[Code getDictionaryLibraries] Found __auto_cached__ library, adding to list.');
                    finalLibraryList = [AUTO_CACHED_LIBRARY_ROW, ...libraries];
                } else {
                    console.log('[Code getDictionaryLibraries] __auto_cached__ data not found.');
                }
                // <<< Отправляем итоговый список С requestId >>>
                figma.ui.postMessage({ type: 'dictionaryLibrariesResponse', libraries: finalLibraryList, requestId }); 
                console.log(`[Code] Sent dictionaryLibrariesResponse with ${finalLibraryList.length} libraries for request ${requestId}.`);
            } catch (error: any) {
                 console.error('[Code] Error getting dictionary libraries:', error);
                 // <<< Отправляем ошибку С requestId >>>
                 figma.ui.postMessage({ type: 'dictionaryError', payload: 'Failed to load libraries for dictionary view.', requestId });
            }
            break;
        }

        // <<< НОВЫЕ ОБРАБОТЧИКИ ДЛЯ ПОНЯТИЙ >>>
        case 'getDictionaryConcepts':
            // <<< ИСПРАВЛЕНО: Проверяем msg.libraryId, используя type assertion >>>
            const conceptsLibraryId = (msg as any).libraryId;
            if (conceptsLibraryId) {
                // <<< ДОБАВЛЯЕМ ЛОГ >>>
                console.log(`[Code] Handling getDictionaryConcepts for library: ${conceptsLibraryId}`);
                try {
                    const concepts = await getConceptsForLibrary(conceptsLibraryId);
                    // <<< ДОБАВЛЯЕМ ЛОГ перед отправкой >>>
                    console.log(`[Code] Sending dictionaryConceptsResponse for ${conceptsLibraryId} with ${Object.keys(concepts || {}).length} concepts.`);
                    figma.ui.postMessage({ type: 'dictionaryConceptsResponse', libraryId: conceptsLibraryId, concepts });
                } catch (error) {
                    console.error(`[Code] Error getting concepts for library ${conceptsLibraryId}:`, error);
                    figma.ui.postMessage({ type: 'dictionaryError', libraryId: conceptsLibraryId, error: `Failed to get concepts for library ${conceptsLibraryId}` });
                }
            } else {
                console.error('[Code] Missing libraryId in getDictionaryConcepts message');
            }
            break;

        case 'getDictionaryLanguages':
             // <<< ИСПРАВЛЕНО: Проверяем msg.libraryId, используя type assertion >>>
            const langsLibraryId = (msg as any).libraryId;
            if (langsLibraryId) {
                // <<< ДОБАВЛЯЕМ ЛОГ >>>
                console.log(`[Code] Handling getDictionaryLanguages for library: ${langsLibraryId}`);
                try {
                    const languages = await getLanguagesForLibrary(langsLibraryId);
                     // <<< ДОБАВЛЯЕМ ЛОГ перед отправкой >>>
                    console.log(`[Code] Sending dictionaryLanguagesResponse for ${langsLibraryId} with languages: [${languages.join(', ')}]`);
                    figma.ui.postMessage({ type: 'dictionaryLanguagesResponse', libraryId: langsLibraryId, languages });
                } catch (error) {
                    console.error(`[Code] Error getting languages for library ${langsLibraryId}:`, error);
                    figma.ui.postMessage({ type: 'dictionaryError', libraryId: langsLibraryId, error: `Failed to get languages for library ${langsLibraryId}` });
                }
            } else {
                console.error('[Code] Missing libraryId in getDictionaryLanguages message');
            }
            break;

        // <<< ДОБАВЛЯЕМ ОБРАБОТЧИК для addOrUpdateConcept (вызывается из DictionaryView) >>>
        case 'addOrUpdateConcept': {
            // Этот кейс используется и для создания нового (пустого) понятия
            const conceptLibId = (msg as any).libraryId;
            const langCodeA = (msg as any).langCodeA;
            const textA = (msg as any).textA;
            const langCodeB = (msg as any).langCodeB;
            const textB = (msg as any).textB;

            if (conceptLibId) { // Минимум нужен ID библиотеки
                console.log(`[Code] Handling addOrUpdateConcept for library ${conceptLibId}.`);
                try {
                    const conceptUUID = await addOrUpdateConcept(
                        conceptLibId,
                        langCodeA || '', // Передаем пустые строки, если не задано
                        textA || '',
                        langCodeB || '',
                        textB || ''
                    );
                    if (conceptUUID) {
                         console.log(`[Code] Concept ${conceptUUID} added/updated successfully.`);
                         // Отправляем сообщение об успехе и перезапрашиваем данные
                         figma.ui.postMessage({ type: 'dictionaryUpdateResponse', success: true });
                         // await sendLibraryDataConcepts(conceptLibId); // TODO: Нужна функция для отправки КОНЦЕПТОВ
                    } else {
                         console.warn('[Code] Failed to add/update concept (returned null).');
                         figma.ui.postMessage({ type: 'dictionaryError', payload: 'Failed to create or update concept.' });
                    }
                } catch (error: any) {
                    console.error('[Code] Error in addOrUpdateConcept:', error);
                    figma.ui.postMessage({ type: 'dictionaryError', payload: 'Error creating/updating concept: ' + error.message });
                }
            } else {
                console.error('[Code] Invalid payload for addOrUpdateConcept (missing libraryId):', msg);
            }
            break;
        }

        // <<< ДОБАВЛЯЕМ ОБРАБОТЧИК для updateTranslationInConcept >>>
        case 'updateTranslationInConcept': {
            const libId = (msg as any).libraryId;
            const conceptUUID = (msg as any).conceptUUID;
            const langCode = (msg as any).langCode;
            const translation = (msg as any).translation;

            if (libId && conceptUUID && langCode && typeof translation === 'string') {
                 console.log(`[Code] Handling updateTranslationInConcept: Lib=${libId}, Concept=${conceptUUID}, Lang=${langCode}`);
                try {
                    const success = await updateTranslationInConcept(libId, conceptUUID, langCode, translation);
                    if (success) {
                        console.log('[Code] Translation in concept updated successfully.');
                        figma.ui.postMessage({ type: 'dictionaryUpdateResponse', success: true }); 
                        // TODO: Обновить данные?
                    } else {
                        console.warn('[Code] Failed to update translation in concept.');
                        figma.ui.postMessage({ type: 'dictionaryError', payload: 'Failed to update translation.' });
                    }
                } catch (error: any) {
                    console.error('[Code] Error updating translation in concept:', error);
                    figma.ui.postMessage({ type: 'dictionaryError', payload: 'Error updating translation: ' + error.message });
                }
            } else {
                 console.error('[Code] Invalid payload for updateTranslationInConcept:', msg);
                 figma.ui.postMessage({ type: 'dictionaryError', payload: 'Invalid data for updating translation.' });
            }
            break;
        }

        // <<< ДОБАВЛЯЕМ ОБРАБОТЧИК для deleteDictionaryConcept >>>
        case 'deleteDictionaryConcept': {
             const libId = (msg as any).libraryId;
             const conceptUUID = (msg as any).conceptUUID;
             if (libId && conceptUUID) {
                  console.log(`[Code] Handling deleteDictionaryConcept: Concept=${conceptUUID} from Lib=${libId}`);
                  try {
                      const success = await deleteConcept(libId, conceptUUID);
                      if (success) {
                          console.log('[Code] Concept deleted successfully.');
                          figma.ui.postMessage({ type: 'dictionaryUpdateResponse', success: true });
                          // TODO: Обновить данные?
                      } else {
                          console.warn('[Code] Failed to delete concept.');
                          figma.ui.postMessage({ type: 'dictionaryError', payload: 'Failed to delete concept.' });
                      }
                  } catch (error: any) {
                      console.error('[Code] Error deleting concept:', error);
                      figma.ui.postMessage({ type: 'dictionaryError', payload: 'Error deleting concept: ' + error.message });
                  }
             } else {
                  console.error('[Code] Invalid payload for deleteDictionaryConcept:', msg);
                  figma.ui.postMessage({ type: 'dictionaryError', payload: 'Invalid data for deleting concept.' });
             }           
             break;
        }

        // --- Обработчик удаления языка ---
        case 'deleteDictionaryLanguage':
            // Пытаемся получить libraryId и langCode напрямую из msg
             const libId = (msg as any).libraryId;
             const langCode = (msg as any).langCode;

             if (libId && langCode) { // Проверяем, что оба значения получены
                 await handleDeleteDictionaryLanguage(libId, langCode); // Вызываем обработчик
             } else { // Если что-то пошло не так
                 // Используем обновленное логирование для отладки
                 console.error(`[Code] Invalid payload for deleteDictionaryLanguage. Received msg object: ${JSON.stringify(msg)}`);
                  figma.ui.postMessage({ type: 'dictionaryError', payload: 'Invalid data for language deletion.' });
             }
            break;

        default:
            console.warn(`[Code] Unknown message type received: ${msg.type}`);
    }
};

// --- Вспомогательные функции ---

async function sendLibraryData(libraryId: string) {
    try {
        console.log(`[Code: sendLibraryData] Sending concepts and langs for library: ${libraryId}`);
        // Убедимся, что данные прочитаны (используем новую функцию для концептов)
        await ensureConceptDataIsRead(); 
        
        const concepts = await getConceptsForLibrary(libraryId); 
        const langs = await getLanguagesForLibrary(libraryId); 
        
        // <<< ИЗМЕНЕНИЕ: Снова отправляем данные ВНУТРИ payload >>>
        const payload = { 
            libraryId: libraryId, 
            concepts: concepts || {}, 
            langs: langs.sort()
        };
        figma.ui.postMessage({ type: 'libraryDataUpdate', payload: payload });
        console.log(`[Code: sendLibraryData] Sent libraryDataUpdate with concepts/langs for ${libraryId} inside payload`);

    } catch (error: any) {
        console.error(`[Code: sendLibraryData] Error getting data for library ${libraryId}:`, error);
        figma.ui.postMessage({ type: 'dictionaryError', payload: `Failed to load data for library ${libraryId}.` }); // Keep error payload as is
    }
}

/**
 * Обрабатывает удаление языка из библиотеки и отправляет обновленные данные в UI.
 * @param libraryId ID библиотеки.
 * @param langCode Код языка для удаления.
 */
async function handleDeleteDictionaryLanguage(libraryId: string, langCode: string): Promise<void> {
    try {
        console.log(`[Code] Handling delete language request for lang "${langCode}" in library "${libraryId}"...`);
        const success = await deleteLanguageFromLibrary(libraryId, langCode);
        if (success) {
            console.log(`[Code] Language "${langCode}" deleted successfully from library "${libraryId}". Sending update to UI...`);
            await sendLibraryData(libraryId); // Отправляем обновленные данные
        } else {
            console.warn(`[Code] Failed to delete language "${langCode}" from library "${libraryId}" (likely not found).`);
            // Можно отправить уведомление об ошибке или просто ничего не делать, т.к. данные не изменились
            figma.ui.postMessage({ type: 'dictionaryError', payload: `Language "${langCode}" not found in the library.` });
        }
    } catch (error: any) {
        console.error(`[Code] Error deleting language "${langCode}" from library "${libraryId}":`, error);
        figma.ui.postMessage({ type: 'dictionaryError', payload: 'Failed to delete language.' });
    }
} 