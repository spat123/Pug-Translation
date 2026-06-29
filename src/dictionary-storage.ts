/// <reference types="@figma/plugin-typings" />

// import { v4 as uuidv4 } from 'uuid'; // <<< УДАЛЯЕМ зависимость от uuid

// +++ Простая функция для генерации ID +++
function generateSimpleId(prefix: string = 'id'): string {
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).substring(2, 9)}`;
}
// ++++++++++++++++++++++++++++++++++++++++

// --- Типы для новой структуры ---
interface LanguageTranslations {
    [langCode: string]: string; // { "ru": "Привет", "en": "Hello" }
}

interface LibraryData {
    [sourceTextKey: string]: LanguageTranslations;
}

interface DictionaryStorageData {
    [libraryId: string]: LibraryData;
}

// --- Типы для новой структуры "Понятий" ---
interface ConceptTranslations {
    [langCode: string]: string; // { "en": "Hello", "ru": "Привет" }
}

export interface ConceptEntry {
    // UUID понятия является ключом
    [conceptUUID: string]: ConceptTranslations;
}

interface LibraryConceptData {
    concepts: ConceptEntry;
    // Можно добавить метаданные библиотеки сюда, если нужно (например, имя)
    // name?: string;
}

// +++ Выносим тип значения метаданных +++
interface LibraryMetaValue {
    name: string;
    activeLanguages?: string[];
    /** LRU order for __auto_cached__ concept UUIDs (oldest first). */
    autoCachedLru?: string[];
}
// +++++++++++++++++++++++++++++++++++++++

interface DictionaryConceptStorageData {
    [libraryId: string]: LibraryConceptData; // libraryId может быть UUID или читаемым именем
}

interface LibraryMetadata {
    [libraryId: string]: LibraryMetaValue;
}

// --- Константы и Переменные Хранилища ---
const STORAGE_KEY = 'dictionaryStorage_v1'; // Новый ключ и версия
const METADATA_STORAGE_KEY = 'dictionaryMetadata_v1'; // Отдельный ключ для метаданных
const CONCEPT_STORAGE_KEY = 'dictionaryConceptStorage_v1'; // Новый ключ для данных понятий
let localDictionaryData: DictionaryStorageData | null = null; // Локальное хранилище
let localConceptData: DictionaryConceptStorageData | null = null; // Локальное хранилище для концептов
let localMetadata: LibraryMetadata | null = null; // Локальное хранилище для метаданных
let storageReadPromise: Promise<void> | null = null; // Промис для однократного чтения
let metadataReadPromise: Promise<void> | null = null;
let conceptDataReadPromise: Promise<void> | null = null;
let saveTimeoutId: number | null = null; // ID таймера для debounce сохранения
let metadataSaveTimeoutId: number | null = null;
let conceptSaveTimeoutId: number | null = null;
const SAVE_DEBOUNCE_DELAY = 500; // ms
const AUTO_CACHED_LIBRARY_ID = '__auto_cached__';
const AUTO_CACHED_MAX_CONCEPTS = 500;

/**
 * Асинхронно читает данные словаря из clientStorage в локальную переменную.
 * Использует промис, чтобы избежать множественного чтения при параллельных запросах.
 */
export async function ensureStorageIsRead(): Promise<void> {
    if (localDictionaryData !== null) {
        return; // Уже прочитано
    }
    if (storageReadPromise) {
        return storageReadPromise; // Уже читается
    }

    storageReadPromise = (async () => {
        try {
            console.log('[DictionaryStorage] Reading data from clientStorage...');
            const storedData = await figma.clientStorage.getAsync(STORAGE_KEY);

            // Простейшая валидация структуры (можно улучшить)
            if (typeof storedData === 'object' && storedData !== null) {
                localDictionaryData = storedData as DictionaryStorageData;
                console.log(
                    `[DictionaryStorage] Data read successfully, ${Object.keys(localDictionaryData).length} libraries found.`
                );
                // TODO: Добавить более строгую валидацию структуры данных
            } else {
                localDictionaryData = {}; // Инициализация пустым объектом, если ничего нет или формат неверный
                console.log('[DictionaryStorage] No valid data found, initializing empty storage.');
            }
        } catch (e: any) {
            console.error('[DictionaryStorage] Error reading data from clientStorage:', e);
            if (
                e.message &&
                e.message.includes('Cannot access client storage without a plugin ID')
            ) {
                console.warn(
                    '[DictionaryStorage] Caught "Cannot access client storage" error. Initializing empty storage as a fallback.'
                );
                localDictionaryData = {};
            } else {
                localDictionaryData = {}; // Пока инициализируем пустым
            }
        }
    })();

    await storageReadPromise;
    storageReadPromise = null; // Сбрасываем промис после завершения
}

// --- Вспомогательная функция для сохранения ---
/**
 * Реализует отложенное сохранение данных в clientStorage с использованием debounce.
 */
async function debouncedSaveDataToStorage(): Promise<void> {
    if (saveTimeoutId !== null) {
        clearTimeout(saveTimeoutId);
        console.log('[DictionaryStorage] Debounce: Clearing previous save timeout.');
    }

    saveTimeoutId = setTimeout(async () => {
        if (localDictionaryData === null) {
            console.error(
                '[DictionaryStorage] Debounce: Attempted to save when data is not loaded.'
            );
            saveTimeoutId = null; // Сбрасываем ID после выполнения
            return;
        }
        try {
            console.log(
                `[DictionaryStorage] Debounce: Saving data after ${SAVE_DEBOUNCE_DELAY}ms delay...`
            );
            await figma.clientStorage.setAsync(STORAGE_KEY, localDictionaryData);
            console.log('[DictionaryStorage] Debounce: Data saved successfully.');
        } catch (e) {
            console.error('[DictionaryStorage] Debounce: Error saving data to clientStorage:', e);
        }
        saveTimeoutId = null; // Сбрасываем ID после выполнения
    }, SAVE_DEBOUNCE_DELAY);
}

// --- Функции для работы с Метаданными Библиотек (Имена) ---

/**
 * Получает имя библиотеки по ее ID.
 * @param libraryId ID библиотеки.
 * @returns Имя библиотеки или null, если не найдено.
 */
export async function getLibraryNameInternal(libraryId: string): Promise<string | null> {
    await ensureStorageIsRead();
    if (!localDictionaryData) {
        console.warn(`[getLibraryNameInternal] localDictionaryData is null.`);
        return null;
    }
    const libraryNamesSection = localDictionaryData['_library_names_'];
    if (!libraryNamesSection) {
        console.warn(`[getLibraryNameInternal] _library_names_ section not found.`);
        return null;
    }
    const nameEntry = libraryNamesSection[libraryId];
    if (!nameEntry) {
        console.warn(
            `[getLibraryNameInternal] Entry for libraryId "${libraryId}" not found in _library_names_.`
        );
        return null;
    }
    if (typeof nameEntry === 'object' && nameEntry !== null && typeof nameEntry.name === 'string') {
        console.log(`[getLibraryNameInternal] Found name for "${libraryId}": "${nameEntry.name}"`);
        return nameEntry.name || null;
    } else {
        console.warn(
            `[getLibraryNameInternal] Unexpected structure for library name entry "${libraryId}":`,
            nameEntry
        );
        return null;
    }
}

// --- Функции для работы с Библиотеками ---

/**
 * Возвращает список ID всех существующих библиотек.
 */
export async function getLibraryIds(): Promise<string[]> {
    await ensureMetadataIsRead();
    if (!localMetadata) return [];
    return Object.keys(localMetadata);
}

/**
 * Возвращает данные конкретной библиотеки.
 * @param libraryId ID библиотеки.
 * @returns Объект LibraryData или null, если библиотека не найдена.
 */
export async function getLibraryData(libraryId: string): Promise<LibraryData | null> {
    await ensureStorageIsRead();
    if (!localDictionaryData || !localDictionaryData[libraryId]) {
        return null;
    }
    // Возвращаем копию, чтобы избежать внешних мутаций?
    // Пока возвращаем напрямую для простоты.
    return localDictionaryData[libraryId];
}

/**
 * Удаляет библиотеку из хранилища.
 * @param libraryId ID библиотеки для удаления.
 * @returns true, если библиотека была найдена и удалена, иначе false.
 */
export async function deleteLibrary(libraryId: string): Promise<boolean> {
    // <<< ИЗМЕНЕНИЕ: Читаем оба хранилища >>>
    await ensureMetadataIsRead();
    await ensureConceptDataIsRead();

    if (!localMetadata || !localConceptData) {
        console.error('[DictionaryStorage] Cannot delete library, storage not initialized.');
        return false;
    }

    // <<< ИЗМЕНЕНИЕ: Проверяем наличие в МЕТАДАННЫХ >>>
    if (!localMetadata[libraryId]) {
        console.warn(`[DictionaryStorage] Library metadata "${libraryId}" not found for deletion.`);
        // Проверяем на всякий случай и в данных понятий (хотя они должны быть синхронизированы)
        if (!localConceptData[libraryId]) {
            console.warn(`[DictionaryStorage] Library concept data "${libraryId}" also not found.`);
        }
        return false; // Библиотека не найдена
    }

    // <<< ЯВНЫЙ ЗАПРЕТ УДАЛЕНИЯ __auto_cached__ >>>
    if (libraryId === '__auto_cached__') {
        console.warn(
            '[DictionaryStorage] Attempted to delete the __auto_cached__ library. Operation aborted.'
        );
        return false; // Нельзя удалять автоматическую библиотеку
    }

    // <<< ИЗМЕНЕНИЕ: Удаляем из обоих хранилищ >>>
    let metadataDeleted = false;
    let conceptDataDeleted = false;

    if (localMetadata[libraryId]) {
        delete localMetadata[libraryId];
        metadataDeleted = true;
        console.log(`[DictionaryStorage] Library metadata "${libraryId}" deleted locally.`);
    }
    if (localConceptData[libraryId]) {
        delete localConceptData[libraryId];
        conceptDataDeleted = true;
        console.log(`[DictionaryStorage] Library concept data "${libraryId}" deleted locally.`);
    }

    // <<< ИЗМЕНЕНИЕ: Сохраняем ОБА хранилища, если что-то удалилось >>>
    if (metadataDeleted) {
        await debouncedSaveMetadataToStorage();
    }
    if (conceptDataDeleted) {
        await debouncedSaveConceptDataToStorage();
    }

    // Возвращаем true, если удалили хотя бы из одного места (в идеале из обоих)
    return metadataDeleted || conceptDataDeleted;
}

/**
 * Добавляет новую библиотеку с заданным именем.
 * Создает запись в метаданных и пустую запись в хранилище понятий.
 * Если библиотека с таким именем уже существует, возвращает ее ID.
 * @param name Имя новой библиотеки.
 * @returns ID новой или существующей библиотеки, или null в случае ошибки.
 */
export async function addLibrary(name: string): Promise<string | null> {
    await ensureMetadataIsRead();
    await ensureConceptDataIsRead(); // Убедимся, что оба хранилища прочитаны
    if (!localMetadata || !localConceptData) {
        console.error('[DictionaryStorage] Cannot add library, storage not initialized.');
        return null;
    }

    const trimmedName = name.trim();
    if (!trimmedName) {
        console.error('[DictionaryStorage] Library name cannot be empty.');
        return null;
    }

    // Проверка на дубликат имени
    const existingLibrary = Object.entries(localMetadata).find(
        ([, meta]) => meta.name === trimmedName
    );
    if (existingLibrary) {
        console.warn(
            `[DictionaryStorage] Library with name \"${trimmedName}\" already exists (ID: ${existingLibrary[0]}). Returning existing ID.`
        );
        // Возвращаем ID существующей библиотеки, чтобы UI мог на нее переключиться
        return existingLibrary[0];
    }

    const newLibraryId = generateSimpleId('lib'); // Используем простую генерацию ID

    // Добавляем метаданные
    localMetadata[newLibraryId] = { name: trimmedName };
    // Добавляем пустую запись в хранилище понятий
    localConceptData[newLibraryId] = { concepts: {} };

    console.log(
        `[DictionaryStorage] Library \"${trimmedName}\" (ID: ${newLibraryId}) added locally.`
    );
    await debouncedSaveMetadataToStorage();
    await debouncedSaveConceptDataToStorage(); // Сохраняем оба хранилища
    return newLibraryId;
}

// --- Функции для работы с Записями и Языками внутри Библиотеки ---

/**
 * Добавляет или обновляет перевод для ключа/языка в библиотеке.
 * @param libraryId ID библиотеки.
 * @param sourceTextKey Ключ (исходный текст).
 * @param langCode Код языка.
 * @param translation Текст перевода.
 */
export async function updateTranslation(
    libraryId: string,
    sourceTextKey: string,
    langCode: string,
    translation: string
): Promise<void> {
    await ensureStorageIsRead();
    if (!localDictionaryData) {
        console.error('[DictionaryStorage] Cannot update translation, storage not initialized.');
        return;
    }

    // Инициализируем библиотеку, если ее нет
    if (!localDictionaryData[libraryId]) {
        localDictionaryData[libraryId] = {};
        console.log(`[DictionaryStorage] Initialized new library data for "${libraryId}".`);
    }

    // Инициализируем запись для ключа, если ее нет
    if (!localDictionaryData[libraryId][sourceTextKey]) {
        localDictionaryData[libraryId][sourceTextKey] = {};
        console.log(
            `[DictionaryStorage] Initialized new key entry for "${sourceTextKey}" in library "${libraryId}".`
        );
    }

    // Проверяем, изменился ли перевод, чтобы не сохранять зря
    if (localDictionaryData[libraryId][sourceTextKey][langCode] === translation) {
        // console.log(`[DictionaryStorage] Translation for "${sourceTextKey}" [${langCode}] is already up-to-date.`);
        return; // Ничего не изменилось
    }

    // Обновляем перевод
    localDictionaryData[libraryId][sourceTextKey][langCode] = translation;
    console.log(
        `[DictionaryStorage] Translation updated for "${sourceTextKey}" [${langCode}] in library "${libraryId}".`
    );

    await debouncedSaveDataToStorage(); // Сохраняем все изменения
}

/**
 * Возвращает объект со всеми переводами для данного ключа в библиотеке.
 * @param libraryId ID библиотеки.
 * @param sourceTextKey Ключ (исходный текст).
 * @returns Объект LanguageTranslations или null, если ключ не найден.
 */
export async function getTranslationsByKey(
    libraryId: string,
    sourceTextKey: string
): Promise<LanguageTranslations | null> {
    await ensureStorageIsRead();
    const libraryData = await getLibraryData(libraryId);
    if (!libraryData || !libraryData[sourceTextKey]) {
        return null;
    }
    // Возвращаем копию? Пока нет.
    return libraryData[sourceTextKey];
}

/**
 * Возвращает массив всех ключей (исходных текстов), существующих в библиотеке.
 * @param libraryId ID библиотеки.
 * @returns Массив строк (ключей).
 */
export async function getKeysForLibrary(libraryId: string): Promise<string[]> {
    await ensureStorageIsRead();
    const libraryData = await getLibraryData(libraryId);
    if (!libraryData) {
        return [];
    }
    return Object.keys(libraryData);
}

// --- Функции для работы с Ключами (Строками) ---

/**
 * Добавляет новый ключ (исходный текст) в библиотеку.
 * Изначально у ключа не будет переводов.
 * @param libraryId ID библиотеки.
 * @param sourceTextKey Новый ключ (исходный текст).
 * @returns true, если ключ успешно добавлен, false если он уже существует или произошла ошибка.
 */
export async function addKeyToLibrary(libraryId: string, sourceTextKey: string): Promise<boolean> {
    await ensureStorageIsRead();
    if (!localDictionaryData) {
        console.error('[DictionaryStorage] Cannot add key, storage not initialized.');
        return false;
    }
    // Инициализируем библиотеку, если ее нет
    if (!localDictionaryData[libraryId]) {
        localDictionaryData[libraryId] = {};
    }

    if (localDictionaryData[libraryId][sourceTextKey]) {
        console.warn(
            `[DictionaryStorage] Key "${sourceTextKey}" already exists in library "${libraryId}".`
        );
        return false; // Ключ уже существует
    }

    localDictionaryData[libraryId][sourceTextKey] = {}; // Добавляем ключ с пустым объектом переводов
    console.log(`[DictionaryStorage] Key "${sourceTextKey}" added to library "${libraryId}".`);

    await debouncedSaveDataToStorage();
    return true;
}

/**
 * Удаляет ключ (исходный текст) и все его переводы из библиотеки.
 * @param libraryId ID библиотеки.
 * @param sourceTextKey Ключ (исходный текст) для удаления.
 * @returns true, если ключ успешно удален, false если он не найден или произошла ошибка.
 */
export async function deleteKeyFromLibrary(
    libraryId: string,
    sourceTextKey: string
): Promise<boolean> {
    await ensureStorageIsRead();
    if (
        !localDictionaryData ||
        !localDictionaryData[libraryId] ||
        !localDictionaryData[libraryId][sourceTextKey]
    ) {
        console.warn(
            `[DictionaryStorage] Key "${sourceTextKey}" not found in library "${libraryId}" for deletion.`
        );
        return false; // Библиотеки или ключа нет
    }

    delete localDictionaryData[libraryId][sourceTextKey];
    console.log(`[DictionaryStorage] Key "${sourceTextKey}" deleted from library "${libraryId}".`);

    await debouncedSaveDataToStorage();
    return true;
}

// --- Функции для работы с Языками (Колонками) ---

/**
 * Добавляет язык в список "активных" языков библиотеки в метаданных.
 * Не добавляет переводы в сами понятия.
 * @param libraryId ID библиотеки.
 * @param langCode Код языка для добавления.
 * @returns true, если язык был успешно добавлен (или уже существовал), иначе false.
 */
export async function addLanguageToLibrary(libraryId: string, langCode: string): Promise<boolean> {
    // <<< ПОЛНОСТЬЮ ПЕРЕПИСАНА >>>
    await ensureMetadataIsRead();
    if (!localMetadata) {
        console.error('[DictionaryStorage] Cannot add language, metadata not initialized.');
        return false;
    }
    if (!localMetadata[libraryId]) {
        console.warn(
            `[DictionaryStorage] Library metadata not found for ID: ${libraryId}. Cannot add language.`
        );
        // Возможно, стоит создать метаданные здесь, если библиотека точно существует?
        // Пока возвращаем false.
        return false;
    }

    // Инициализируем массив, если его нет
    if (!localMetadata[libraryId].activeLanguages) {
        localMetadata[libraryId].activeLanguages = [];
    }

    // Добавляем язык, если его еще нет
    if (!localMetadata[libraryId].activeLanguages!.includes(langCode)) {
        localMetadata[libraryId].activeLanguages!.push(langCode);
        console.log(
            `[DictionaryStorage] Added language '${langCode}' to active list for library '${libraryId}'.`
        );
        await debouncedSaveMetadataToStorage(); // Сохраняем метаданные
        return true;
    } else {
        console.log(
            `[DictionaryStorage] Language '${langCode}' already exists in active list for library '${libraryId}'.`
        );
        return true; // Считаем успешным, если уже есть
    }
}

/**
 * Удаляет все переводы для указанного языка из всех понятий в библиотеке.
 * @param libraryId ID библиотеки.
 * @param langCodeToDelete Код языка для удаления.
 * @returns true, если язык был найден и хотя бы один перевод удален, иначе false.
 */
export async function deleteLanguageFromLibrary(
    libraryId: string,
    langCodeToDelete: string
): Promise<boolean> {
    await ensureConceptDataIsRead();
    if (!localConceptData) {
        console.error('[deleteLanguageFromLibrary] Concept data storage not initialized.');
        return false; // Добавим проверку на null для localConceptData
    }

    // +++ Добавим инициализацию и здесь для консистентности, хотя она менее критична +++
    if (!localConceptData[libraryId]) {
        // Если библиотеки нет, то и удалять нечего.
        console.warn(
            `[deleteLanguageFromLibrary] Library "${libraryId}" not found for deletion of language "${langCodeToDelete}". No action taken.`
        );
        return false;
    } else if (!localConceptData[libraryId].concepts) {
        // Если у библиотеки нет объекта concepts, то и удалять нечего.
        console.warn(
            `[deleteLanguageFromLibrary] Library "${libraryId}" has no concepts object. No action taken for language "${langCodeToDelete}".`
        );
        return false;
    }
    // --- Конец инициализации ---

    const concepts = localConceptData[libraryId].concepts; // Теперь это безопасно
    let changed = false;

    for (const conceptUUID in concepts) {
        if (Object.prototype.hasOwnProperty.call(concepts, conceptUUID)) {
            const translations = concepts[conceptUUID];
            if (Object.prototype.hasOwnProperty.call(translations, langCodeToDelete)) {
                delete translations[langCodeToDelete];
                console.log(
                    `[deleteLanguageFromLibrary] Deleted lang "${langCodeToDelete}" from concept ${conceptUUID}`
                );
                changed = true;
                if (Object.keys(translations).length === 0) {
                    delete concepts[conceptUUID];
                    console.log(
                        `[deleteLanguageFromLibrary] Removed empty concept ${conceptUUID}`
                    );
                }
            }
        }
    }

    if (changed) {
        await debouncedSaveConceptDataToStorage();
        console.log(
            `[deleteLanguageFromLibrary] Saved changes after deleting language "${langCodeToDelete}" from library ${libraryId}.`
        );
        return true;
    } else {
        console.warn(
            `[deleteLanguageFromLibrary] Language "${langCodeToDelete}" not found in any concept within library ${libraryId}. No changes made.`
        );
        return false;
    }
}

// --- Функции для работы с Понятиями ---

/**
 * Асинхронно читает метаданные библиотек из clientStorage.
 */
async function ensureMetadataIsRead(): Promise<void> {
    if (localMetadata !== null) return;
    if (metadataReadPromise) return metadataReadPromise;

    metadataReadPromise = (async () => {
        try {
            console.log('[DictionaryStorage] Reading metadata from clientStorage...');
            const storedData = await figma.clientStorage.getAsync(METADATA_STORAGE_KEY);
            if (typeof storedData === 'object' && storedData !== null) {
                localMetadata = storedData as LibraryMetadata;
                console.log(
                    `[DictionaryStorage] Metadata read successfully, ${Object.keys(localMetadata).length} libraries found.`
                );
            } else {
                localMetadata = {}; // Инициализация пустым объектом
                console.log(
                    '[DictionaryStorage] No valid metadata found, initializing empty metadata storage.'
                );
            }
        } catch (e) {
            console.error('[DictionaryStorage] Error reading metadata:', e);
            localMetadata = {}; // Инициализация пустым объектом при ошибке
        }
    })();

    await metadataReadPromise;
    metadataReadPromise = null;

    // +++ Гарантируем наличие метаданных для __auto_cached__ (Новая логика с типом) +++
    if (localMetadata) {
        if (localMetadata['__auto_cached__'] === undefined) {
            console.log('[DictionaryStorage] Auto-cached library metadata missing. Creating it...');
            // <<< Создаем константу с явным типом >>>
            const defaultMeta: LibraryMetaValue = {
                name: 'Auto-Cached',
                activeLanguages: [],
            };
            // <<< Присваиваем типизированную константу >>>
            // @ts-ignore - Подавление странной ошибки "not assignable to type 'never'"
            localMetadata['__auto_cached__'] = defaultMeta;

            await debouncedSaveMetadataToStorage();
        }
    }
    // ++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++
}

/**
 * Асинхронно читает данные понятий из clientStorage.
 */
export async function ensureConceptDataIsRead(): Promise<void> {
    if (localConceptData !== null) return;
    if (conceptDataReadPromise) return conceptDataReadPromise;

    conceptDataReadPromise = (async () => {
        try {
            console.log('[DictionaryStorage] Reading concept data from clientStorage...');
            const storedData = await figma.clientStorage.getAsync(CONCEPT_STORAGE_KEY);
            if (typeof storedData === 'object' && storedData !== null) {
                // TODO: Добавить валидацию структуры
                localConceptData = storedData as DictionaryConceptStorageData;
                console.log(`[DictionaryStorage] Concept data read successfully.`);
            } else {
                localConceptData = {}; // Инициализация пустым объектом
                console.log(
                    '[DictionaryStorage] No valid concept data found, initializing empty concept storage.'
                );
            }
        } catch (e) {
            console.error('[DictionaryStorage] Error reading concept data:', e);
            localConceptData = {}; // Инициализация пустым объектом при ошибке
        }
    })();

    await conceptDataReadPromise;
    conceptDataReadPromise = null;
}

/**
 * Отложенное сохранение метаданных.
 */
async function debouncedSaveMetadataToStorage(): Promise<void> {
    if (metadataSaveTimeoutId !== null) {
        clearTimeout(metadataSaveTimeoutId);
    }
    metadataSaveTimeoutId = setTimeout(async () => {
        if (localMetadata === null) {
            console.error(
                '[DictionaryStorage] Debounce Meta: Attempted to save when metadata is not loaded.'
            );
            metadataSaveTimeoutId = null;
            return;
        }
        try {
            console.log(
                `[DictionaryStorage] Debounce Meta: Saving metadata after ${SAVE_DEBOUNCE_DELAY}ms delay...`
            );
            await figma.clientStorage.setAsync(METADATA_STORAGE_KEY, localMetadata);
            console.log('[DictionaryStorage] Debounce Meta: Metadata saved successfully.');
        } catch (e) {
            console.error('[DictionaryStorage] Debounce Meta: Error saving metadata:', e);
        }
        metadataSaveTimeoutId = null;
    }, SAVE_DEBOUNCE_DELAY);
}

/**
 * Отложенное сохранение данных понятий.
 */
async function debouncedSaveConceptDataToStorage(): Promise<void> {
    if (conceptSaveTimeoutId !== null) {
        clearTimeout(conceptSaveTimeoutId);
    }
    conceptSaveTimeoutId = setTimeout(async () => {
        if (localConceptData === null) {
            console.error(
                '[DictionaryStorage] Debounce Concept: Attempted to save when concept data is not loaded.'
            );
            conceptSaveTimeoutId = null;
            return;
        }
        try {
            console.log(
                `[DictionaryStorage] Debounce Concept: Saving concept data after ${SAVE_DEBOUNCE_DELAY}ms delay...`
            );
            await figma.clientStorage.setAsync(CONCEPT_STORAGE_KEY, localConceptData);
            console.log('[DictionaryStorage] Debounce Concept: Concept data saved successfully.');
        } catch (e) {
            console.error('[DictionaryStorage] Debounce Concept: Error saving concept data:', e);
        }
        conceptSaveTimeoutId = null;
    }, SAVE_DEBOUNCE_DELAY);
}

function pruneAutoCachedConceptsIfNeeded(): void {
    if (!localConceptData?.[AUTO_CACHED_LIBRARY_ID]?.concepts || !localMetadata) return;
    const concepts = localConceptData[AUTO_CACHED_LIBRARY_ID].concepts;
    const uuids = Object.keys(concepts);
    if (uuids.length <= AUTO_CACHED_MAX_CONCEPTS) return;

    const meta = localMetadata[AUTO_CACHED_LIBRARY_ID];
    if (!meta) return;

    if (!meta.autoCachedLru) {
        meta.autoCachedLru = [...uuids];
    }

    const lru = meta.autoCachedLru.filter((id) => concepts[id]);
    for (const id of uuids) {
        if (!lru.includes(id)) lru.push(id);
    }
    meta.autoCachedLru = lru;

    const excess = lru.length - AUTO_CACHED_MAX_CONCEPTS;
    for (let i = 0; i < excess; i++) {
        const oldest = lru.shift();
        if (oldest) delete concepts[oldest];
    }

    console.log(
        `[DictionaryStorage] LRU pruned ${excess} concept(s) from ${AUTO_CACHED_LIBRARY_ID} (limit ${AUTO_CACHED_MAX_CONCEPTS}).`
    );
}

function touchAutoCachedConcept(conceptUUID: string): void {
    if (!localMetadata?.[AUTO_CACHED_LIBRARY_ID]) return;
    const meta = localMetadata[AUTO_CACHED_LIBRARY_ID];
    if (!meta.autoCachedLru) meta.autoCachedLru = [];
    meta.autoCachedLru = meta.autoCachedLru.filter((id) => id !== conceptUUID);
    meta.autoCachedLru.push(conceptUUID);
}

function noteAutoCachedConceptAccess(libraryId: string, conceptUUID: string): void {
    if (libraryId !== AUTO_CACHED_LIBRARY_ID) return;
    touchAutoCachedConcept(conceptUUID);
}

/**
 * Immediately persists all pending dictionary data (call before plugin close).
 */
export async function flushAllStorage(): Promise<void> {
    if (saveTimeoutId !== null) {
        clearTimeout(saveTimeoutId);
        saveTimeoutId = null;
    }
    if (metadataSaveTimeoutId !== null) {
        clearTimeout(metadataSaveTimeoutId);
        metadataSaveTimeoutId = null;
    }
    if (conceptSaveTimeoutId !== null) {
        clearTimeout(conceptSaveTimeoutId);
        conceptSaveTimeoutId = null;
    }

    const writes: Promise<void>[] = [];
    if (localDictionaryData !== null) {
        writes.push(
            figma.clientStorage.setAsync(STORAGE_KEY, localDictionaryData).then(() => undefined)
        );
    }
    if (localMetadata !== null) {
        writes.push(
            figma.clientStorage.setAsync(METADATA_STORAGE_KEY, localMetadata).then(() => undefined)
        );
    }
    if (localConceptData !== null) {
        writes.push(
            figma.clientStorage
                .setAsync(CONCEPT_STORAGE_KEY, localConceptData)
                .then(() => undefined)
        );
    }

    if (writes.length > 0) {
        await Promise.all(writes);
        console.log('[DictionaryStorage] flushAllStorage: saved pending data.');
    }
}

/**
 * Получает метаданные (имя и т.д.) библиотеки по ее ID.
 */
export async function getLibraryMetadata(libraryId: string): Promise<{ name: string } | null> {
    await ensureMetadataIsRead();
    return localMetadata?.[libraryId] ?? null;
}

/**
 * Ищет понятие в библиотеке по точному совпадению текста на заданном языке.
 * @param libraryId ID библиотеки.
 * @param langCode Код языка для поиска.
 * @param text Текст для поиска.
 * @returns Объект с conceptUUID и переводами найденного понятия, или null.
 */
export async function findConceptByText(
    libraryId: string,
    langCode: string,
    text: string
): Promise<{ conceptUUID: string; translations: ConceptTranslations } | null> {
    await ensureConceptDataIsRead(); // Убедимся, что данные концептов прочитаны
    if (!localConceptData || !localConceptData[libraryId]?.concepts) {
        // console.log(`[findConceptByText] Library or concepts not found for ID: ${libraryId}`);
        return null;
    }

    const concepts = localConceptData[libraryId].concepts;
    // console.log(`[findConceptByText] Searching for text \"${text}\" in lang \"${langCode}\" within library \"${libraryId}\" (${Object.keys(concepts).length} concepts)`);

    for (const conceptUUID in concepts) {
        if (Object.prototype.hasOwnProperty.call(concepts, conceptUUID)) {
            const translations = concepts[conceptUUID]; // Тип ConceptTranslations
            if (
                translations &&
                typeof translations === 'object' &&
                translations[langCode] === text
            ) {
                noteAutoCachedConceptAccess(libraryId, conceptUUID);
                return { conceptUUID, translations };
            }
        }
    }

    // console.log(`[findConceptByText] Text \"${text}\" not found in lang \"${langCode}\" for library \"${libraryId}\"`);
    return null;
}

/** Pseudo language code when source language is unknown (auto-detect). */
export const UNDEFINED_SOURCE_LANG = 'und';

/**
 * Finds a concept by exact text match in any language column.
 */
export async function findConceptByTextInAnyLanguage(
    libraryId: string,
    text: string
): Promise<{
    conceptUUID: string;
    translations: ConceptTranslations;
    matchedLang: string;
} | null> {
    await ensureConceptDataIsRead();
    if (!localConceptData?.[libraryId]?.concepts) return null;

    const concepts = localConceptData[libraryId].concepts;
    for (const conceptUUID in concepts) {
        if (!Object.prototype.hasOwnProperty.call(concepts, conceptUUID)) continue;
        const translations = concepts[conceptUUID];
        if (!translations || typeof translations !== 'object') continue;

        for (const [langCode, value] of Object.entries(translations)) {
            if (value === text) {
                noteAutoCachedConceptAccess(libraryId, conceptUUID);
                return { conceptUUID, translations, matchedLang: langCode };
            }
        }
    }
    return null;
}

/**
 * Saves a translated segment to the dictionary (lookup + update or create).
 */
export async function saveSegmentTranslationToDictionary(
    libraryId: string,
    sourceText: string,
    sourceLang: string,
    targetLang: string,
    targetText: string
): Promise<void> {
    const trimmedTarget = targetText.trim();
    if (!trimmedTarget) return;

    const existing =
        sourceLang !== 'auto'
            ? await findConceptByText(libraryId, sourceLang, sourceText)
            : await findConceptByTextInAnyLanguage(libraryId, sourceText);

    if (existing) {
        await updateTranslationInConcept(libraryId, existing.conceptUUID, targetLang, trimmedTarget);
        return;
    }

    const sourceLangToSave = sourceLang !== 'auto' ? sourceLang : UNDEFINED_SOURCE_LANG;
    await addOrUpdateConcept(
        libraryId,
        sourceLangToSave,
        sourceText,
        targetLang,
        trimmedTarget
    );
}

/**
 * Renames a library in metadata storage.
 */
export async function renameLibrary(libraryId: string, newName: string): Promise<boolean> {
    await ensureMetadataIsRead();
    if (!localMetadata?.[libraryId]) return false;
    if (libraryId === '__auto_cached__') return false;

    const trimmed = newName.trim();
    if (!trimmed) return false;

    localMetadata[libraryId].name = trimmed;
    await debouncedSaveMetadataToStorage();
    return true;
}

/**
 * Persists name changes from UI library list (inline rename).
 */
export async function applyLibraryListUpdates(
    libraries: { id: string; name: string }[]
): Promise<number> {
    let updated = 0;
    for (const lib of libraries) {
        if (lib.id === '__auto_cached__' || lib.id === '_library_names_') continue;
        const current = await getLibraryMetadata(lib.id);
        if (!current) continue;
        const nextName = lib.name.trim();
        if (!nextName || current.name === nextName) continue;
        if (await renameLibrary(lib.id, nextName)) updated++;
    }
    return updated;
}

/**
 * Добавляет или обновляет понятие в библиотеке на основе пары переводов.
 * Ищет существующее понятие по любому из текстов. Если находит - дополняет переводами.
 * Если не находит - создает новое понятие.
 * @param libraryId ID библиотеки.
 * @param langCodeA Код языка первого текста.
 * @param textA Первый текст.
 * @param langCodeB Код языка второго текста.
 * @param textB Второй текст (перевод).
 * @returns UUID созданного или обновленного понятия, или null в случае ошибки.
 */
export async function addOrUpdateConcept(
    libraryId: string,
    langCodeA: string,
    textA: string,
    langCodeB: string,
    textB: string
): Promise<string | null> {
    await ensureConceptDataIsRead(); // Убедимся, что данные концептов прочитаны
    await ensureMetadataIsRead(); // Убедимся, что метаданные прочитаны

    if (!localConceptData || !localMetadata) {
        console.error('[addOrUpdateConcept] Storage or metadata not initialized.');
        return null;
    }
    // <<< ИСПРАВЛЕНИЕ: Пропускаем проверку метаданных для __auto_cached__ >>>
    if (libraryId !== '__auto_cached__' && !localMetadata[libraryId]) {
        console.warn(
            `[addOrUpdateConcept] Library metadata for ID \"${libraryId}\" does not exist.`
        );
        return null;
    }
    // Инициализируем хранилище концептов для библиотеки, если его еще нет
    if (!localConceptData[libraryId]) {
        localConceptData[libraryId] = { concepts: {} };
        console.log(`[addOrUpdateConcept] Initialized concept data for library \"${libraryId}\".`);
    } else if (!localConceptData[libraryId].concepts) {
        localConceptData[libraryId].concepts = {};
        console.log(
            `[addOrUpdateConcept] Initialized empty concepts object for library \"${libraryId}\".`
        );
    }

    // 1. Проверяем, существует ли уже такое понятие (по одному из текстов)
    const existingConceptData =
        (await findConceptByText(libraryId, langCodeA, textA)) ||
        (await findConceptByText(libraryId, langCodeB, textB));

    // <<< ДОБАВЛЯЕМ ПРОВЕРКУ НА ПУСТЫЕ ВХОДНЫЕ ДАННЫЕ >>>
    if (!textA && !textB && !existingConceptData) {
        // Если оба текста пустые И понятие не найдено по пустому тексту (на всякий случай)
        // Создаем новое ПУСТОЕ понятие
        const newConceptUUID = generateSimpleId('cpt');
        console.log(
            `[addOrUpdateConcept] Creating a new EMPTY concept with UUID: ${newConceptUUID} in library ${libraryId}`
        );
        if (!localConceptData[libraryId].concepts) {
            localConceptData[libraryId].concepts = {};
        }
        localConceptData[libraryId].concepts[newConceptUUID] = {}; // Создаем пустой объект переводов
        await debouncedSaveConceptDataToStorage();
        return newConceptUUID; // Возвращаем UUID нового пустого понятия
    }
    // <<< КОНЕЦ ДОБАВЛЕННОЙ ПРОВЕРКИ >>>

    // 2. Если понятие найдено, обновляем или добавляем переводы
    if (existingConceptData) {
        const conceptUUID = existingConceptData.conceptUUID;
        let needsSave = false;

        // Обновляем перевод A
        if (textA) {
            const conceptData = localConceptData[libraryId].concepts[conceptUUID];
            if (!conceptData) {
                console.error(
                    `[addOrUpdateConcept] Concept data for UUID ${conceptUUID} unexpectedly not found after find!`
                );
                return null; // Не должно происходить
            }

            // Добавляем/обновляем перевод A, если он не совпадает или отсутствует
            if (textA && conceptData[langCodeA] !== textA) {
                conceptData[langCodeA] = textA;
                console.log(
                    `[addOrUpdateConcept] Updated lang \"${langCodeA}\" for concept ${conceptUUID} in library \"${libraryId}\".`
                );
                needsSave = true;
            }
        }
        if (textB) {
            const conceptData = localConceptData[libraryId].concepts[conceptUUID];
            if (!conceptData) {
                console.error(
                    `[addOrUpdateConcept] Concept data for UUID ${conceptUUID} unexpectedly not found after find!`
                );
                return null; // Не должно происходить
            }

            // Добавляем/обновляем перевод B, если он не совпадает или отсутствует
            if (textB && conceptData[langCodeB] !== textB) {
                conceptData[langCodeB] = textB;
                console.log(
                    `[addOrUpdateConcept] Updated lang \"${langCodeB}\" for concept ${conceptUUID} in library \"${libraryId}\".`
                );
                needsSave = true;
            }
        }

        // 4. Сохранение (если были изменения)
        if (needsSave) {
            if (libraryId === AUTO_CACHED_LIBRARY_ID) {
                touchAutoCachedConcept(conceptUUID);
                pruneAutoCachedConceptsIfNeeded();
            }
            await debouncedSaveConceptDataToStorage(); // Используем правильную функцию
        } else {
            // console.log(`[addOrUpdateConcept] No changes detected for concept ${conceptUUID} in library \"${libraryId}\".`);
        }

        return conceptUUID;
    } else {
        // 3. Создание нового понятия
        const newConceptUUID = generateSimpleId('cpt'); // Используем простую генерацию ID
        const newTranslations: ConceptTranslations = {};
        if (textA) newTranslations[langCodeA] = textA;
        if (textB) newTranslations[langCodeB] = textB;

        // Проверка, что хотя бы один текст есть
        if (Object.keys(newTranslations).length === 0) {
            console.warn(
                `[addOrUpdateConcept] Attempted to create a concept with no text in library \"${libraryId}\". Aborting.`
            );
            return null;
        }
        // Добавляем новое понятие в localConceptData.
        localConceptData[libraryId].concepts[newConceptUUID] = newTranslations;
        console.log(
            `[addOrUpdateConcept] Created new concept ${newConceptUUID} in library \"${libraryId}\" with texts for \"${langCodeA}\" and \"${langCodeB}\".`
        );
        if (libraryId === AUTO_CACHED_LIBRARY_ID) {
            touchAutoCachedConcept(newConceptUUID);
            pruneAutoCachedConceptsIfNeeded();
        }
        await debouncedSaveConceptDataToStorage();
        return newConceptUUID;
    }
}

/**
 * Возвращает все понятия (как объект { conceptUUID: translations }) для указанной библиотеки.
 * @param libraryId ID библиотеки.
 * @returns Объект ConceptEntry или пустой объект, если библиотека не найдена или пуста.
 */
export async function getConceptsForLibrary(libraryId: string): Promise<ConceptEntry> {
    await ensureConceptDataIsRead(); // Убедимся, что данные концептов прочитаны
    if (!localConceptData || !localConceptData[libraryId]?.concepts) {
        return {};
    }
    // Возвращаем копию, чтобы избежать прямых мутаций извне? Пока нет.
    return localConceptData[libraryId].concepts;
}

/**
 * Обновляет или добавляет перевод для конкретного языка внутри указанного понятия.
 * @param libraryId ID библиотеки.
 * @param conceptUUID UUID понятия.
 * @param langCode Код языка.
 * @param translation Новый текст перевода (не null / undefined).
 * @returns true, если обновление прошло успешно, false в случае ошибки (библиотека/понятие не найдены).
 */
export async function updateTranslationInConcept(
    libraryId: string,
    conceptUUID: string,
    langCode: string,
    translation: string
): Promise<boolean> {
    await ensureConceptDataIsRead(); // Убедимся, что данные концептов прочитаны
    if (!localConceptData?.[libraryId]?.concepts?.[conceptUUID]) {
        console.warn(
            `[updateTranslationInConcept] Concept ${conceptUUID} not found in library ${libraryId}.`
        );
        return false;
    }
    if (translation === undefined || translation === null) {
        console.warn(
            `[updateTranslationInConcept] Translation cannot be undefined or null for concept ${conceptUUID}, lang ${langCode}.`
        );
        return false;
    }

    const conceptTranslations = localConceptData[libraryId].concepts[conceptUUID];

    if (conceptTranslations[langCode] === translation) {
        // console.log(`[updateTranslationInConcept] Translation for ${conceptUUID} [${langCode}] is already \'${translation}\'. No change.`);
        return true; // Изменений нет, но операция \"успешна\"
    }

    conceptTranslations[langCode] = translation; // Доступ по строке здесь корректен для ConceptTranslations
    console.log(
        `[updateTranslationInConcept] Updated lang \"${langCode}\" to \"${translation}\" for concept ${conceptUUID} in library ${libraryId}.`
    );
    await debouncedSaveConceptDataToStorage(); // Используем правильную функцию
    return true;
}

/**
 * Удаляет понятие целиком из библиотеки.
 * @param libraryId ID библиотеки.
 * @param conceptUUID UUID понятия для удаления.
 * @returns true, если понятие было найдено и удалено, false если нет или в случае ошибки.
 */
export async function deleteConcept(libraryId: string, conceptUUID: string): Promise<boolean> {
    await ensureConceptDataIsRead(); // Убедимся, что данные концептов прочитаны
    if (!localConceptData?.[libraryId]?.concepts?.[conceptUUID]) {
        console.warn(
            `[deleteConcept] Concept ${conceptUUID} not found in library ${libraryId} for deletion.`
        );
        return false;
    }

    delete localConceptData[libraryId].concepts[conceptUUID];
    console.log(`[deleteConcept] Deleted concept ${conceptUUID} from library ${libraryId}.`);
    await debouncedSaveConceptDataToStorage(); // Используем правильную функцию
    return true;
}

// --- Функции для работы с Языками (на основе Понятий) ---

/**
 * Возвращает объединенный список языков для библиотеки:
 * языки, используемые в понятиях + языки, явно добавленные как "активные".
 * @param libraryId ID библиотеки.
 * @returns Массив уникальных кодов языков.
 */
export async function getLanguagesForLibrary(libraryId: string): Promise<string[]> {
    // <<< ПОЛНОСТЬЮ ПЕРЕПИСАНА >>>
    await ensureConceptDataIsRead();
    await ensureMetadataIsRead(); // Убедимся, что метаданные тоже прочитаны

    const languages = new Set<string>();

    // 1. Собираем языки из понятий
    if (localConceptData && localConceptData[libraryId] && localConceptData[libraryId].concepts) {
        const concepts = localConceptData[libraryId].concepts;
        for (const conceptUUID in concepts) {
            if (concepts.hasOwnProperty(conceptUUID)) {
                const translations = concepts[conceptUUID];
                for (const langCode in translations) {
                    if (translations.hasOwnProperty(langCode)) {
                        languages.add(langCode);
                    }
                }
            }
        }
    } else {
        console.warn(`[getLanguagesForLibrary] No concept data found for library ${libraryId}`);
    }

    // 2. Добавляем языки из списка активных в метаданных
    if (localMetadata && localMetadata[libraryId] && localMetadata[libraryId].activeLanguages) {
        localMetadata[libraryId].activeLanguages!.forEach((langCode) => {
            languages.add(langCode);
        });
    } else {
        console.warn(
            `[getLanguagesForLibrary] No metadata or activeLanguages found for library ${libraryId}`
        );
    }

    const uniqueLangs = Array.from(languages);
    console.log(
        `[getLanguagesForLibrary] Combined languages for library ${libraryId}:`,
        uniqueLangs
    );
    return uniqueLangs;
}

// --- Export / Import ---

/** Figma clientStorage is ~1 MB; warn before hitting the limit. */
export const STORAGE_WARN_BYTES = 800_000;

export async function estimateDictionaryStorageBytes(): Promise<number> {
    await ensureStorageIsRead();
    await ensureMetadataIsRead();
    await ensureConceptDataIsRead();
    try {
        const payload = {
            legacy: localDictionaryData,
            concepts: localConceptData,
            metadata: localMetadata,
        };
        return JSON.stringify(payload).length;
    } catch {
        return 0;
    }
}

export interface DictionaryExportFile {
    version: 1;
    exportedAt: string;
    library: {
        id: string;
        name: string;
        languages: string[];
        concepts: ConceptEntry;
    };
}

export async function exportLibrarySnapshot(
    libraryId: string
): Promise<DictionaryExportFile | null> {
    await ensureConceptDataIsRead();
    await ensureMetadataIsRead();
    const concepts = await getConceptsForLibrary(libraryId);
    const languages = await getLanguagesForLibrary(libraryId);
    const metadata = await getLibraryMetadata(libraryId);
    return {
        version: 1,
        exportedAt: new Date().toISOString(),
        library: {
            id: libraryId,
            name: metadata?.name || libraryId,
            languages,
            concepts: JSON.parse(JSON.stringify(concepts)) as ConceptEntry,
        },
    };
}

export async function importLibrarySnapshot(
    data: DictionaryExportFile,
    targetLibraryId: string
): Promise<{ imported: number; skipped: number }> {
    await ensureConceptDataIsRead();
    await ensureMetadataIsRead();
    if (!localConceptData || !localMetadata) {
        return { imported: 0, skipped: 0 };
    }

    if (!localConceptData[targetLibraryId]) {
        localConceptData[targetLibraryId] = { concepts: {} };
    }
    if (!localConceptData[targetLibraryId].concepts) {
        localConceptData[targetLibraryId].concepts = {};
    }

    let imported = 0;
    let skipped = 0;
    const targetConcepts = localConceptData[targetLibraryId].concepts;

    for (const [uuid, translations] of Object.entries(data.library.concepts || {})) {
        const newUuid = targetConcepts[uuid] ? generateSimpleId('cpt') : uuid;
        if (targetConcepts[uuid] && newUuid !== uuid) skipped++;
        targetConcepts[newUuid] = { ...translations };
        imported++;
    }

    for (const lang of data.library.languages || []) {
        if (!localMetadata[targetLibraryId]) {
            localMetadata[targetLibraryId] = { name: data.library.name, activeLanguages: [] };
        }
        const active = localMetadata[targetLibraryId].activeLanguages || [];
        if (!active.includes(lang)) {
            active.push(lang);
            localMetadata[targetLibraryId].activeLanguages = active;
        }
    }

    await flushAllStorage();
    return { imported, skipped };
}
