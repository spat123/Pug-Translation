import {
    ensureStorageIsRead,
    getLibraryIds,
    getLanguagesForLibrary,
    addLanguageToLibrary,
    deleteLibrary,
    addLibrary,
    getConceptsForLibrary,
    updateTranslationInConcept,
    deleteConcept,
    addOrUpdateConcept,
    ensureConceptDataIsRead,
    deleteLanguageFromLibrary,
    exportLibrarySnapshot,
    importLibrarySnapshot,
    applyLibraryListUpdates,
} from '../dictionary-storage';
import { validateDictionaryExportFile } from '../dictionary/validate-export';
import { postDictionaryError } from '../plugin-messages';
import {
    AUTO_CACHED_LIBRARY_ROW,
    buildSortedLibraryRowsWithInternalNames,
    buildSortedLibraryRowsWithMetadata,
    buildSimpleLibraryList,
    excludeAutoCachedId,
    excludeReservedLibraryIds,
} from './dictionary-helpers';

async function sendLibraryData(libraryId: string): Promise<void> {
    try {
        await ensureConceptDataIsRead();
        const concepts = await getConceptsForLibrary(libraryId);
        const langs = await getLanguagesForLibrary(libraryId);
        figma.ui.postMessage({
            type: 'libraryDataUpdate',
            payload: {
                libraryId,
                concepts: concepts || {},
                langs: langs.sort(),
            },
        });
    } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : String(error);
        postDictionaryError(`Failed to load data for library ${libraryId}: ${msg}`);
    }
}

async function handleDeleteDictionaryLanguage(libraryId: string, langCode: string): Promise<void> {
    try {
        const success = await deleteLanguageFromLibrary(libraryId, langCode);
        if (success) {
            await sendLibraryData(libraryId);
        } else {
            postDictionaryError(`Language "${langCode}" not found in the library.`);
        }
    } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : String(error);
        postDictionaryError(`Failed to delete language: ${msg}`);
    }
}

export async function handleGetLibraryListSimple(): Promise<void> {
    try {
        const list = await buildSimpleLibraryList();
        figma.ui.postMessage({ type: 'libraryListSimpleUpdate', payload: list });
    } catch {
        figma.ui.postMessage({ type: 'libraryListSimpleUpdate', payload: [] });
    }
}

export async function handleAddDictionaryLanguage(
    libraryId: unknown,
    langCode: unknown
): Promise<void> {
    if (typeof libraryId !== 'string' || typeof langCode !== 'string') {
        postDictionaryError('Internal error adding language column.');
        return;
    }
    try {
        const success = await addLanguageToLibrary(libraryId, langCode);
        if (success) {
            const updatedLangs = await getLanguagesForLibrary(libraryId);
            const updatedConcepts = await getConceptsForLibrary(libraryId);
            figma.ui.postMessage({
                type: 'dictionaryLanguagesResponse',
                libraryId,
                languages: updatedLangs,
            });
            figma.ui.postMessage({
                type: 'dictionaryConceptsResponse',
                libraryId,
                concepts: updatedConcepts,
            });
            figma.ui.postMessage({ type: 'dictionaryUpdateResponse', success: true });
        } else {
            figma.ui.postMessage({
                type: 'dictionaryUpdateResponse',
                success: false,
                error: 'Failed to add language column',
            });
        }
    } catch (e: unknown) {
        const msg = e instanceof Error ? e.message : String(e);
        postDictionaryError(`Error adding language column: ${msg}`);
    }
}

export async function handleUpdateLibraryList(libraries: unknown): Promise<void> {
    if (!Array.isArray(libraries)) return;
    try {
        await applyLibraryListUpdates(
            libraries as { id: string; name: string }[]
        );

        const normalIds = excludeReservedLibraryIds(await getLibraryIds());
        const rows = await buildSortedLibraryRowsWithMetadata(normalIds);
        await ensureConceptDataIsRead();
        const autoCachedConcepts = await getConceptsForLibrary('__auto_cached__');
        const payload =
            autoCachedConcepts !== null && typeof autoCachedConcepts === 'object'
                ? [AUTO_CACHED_LIBRARY_ROW, ...rows]
                : rows;

        figma.ui.postMessage({ type: 'libraryListUpdate', payload });
        figma.ui.postMessage({ type: 'libraryListSimpleUpdate', payload: rows });
    } catch (e: unknown) {
        const msg = e instanceof Error ? e.message : String(e);
        postDictionaryError(`Failed to update libraries: ${msg}`);
    }
}

export async function handleDeleteLibrary(libraryId: unknown): Promise<void> {
    if (typeof libraryId !== 'string') {
        figma.notify('Internal error: Invalid data for deleting library.', { error: true });
        return;
    }
    try {
        await ensureStorageIsRead();
        const success = await deleteLibrary(libraryId);
        if (success) {
            const ids = await getLibraryIds();
            const rows = await buildSortedLibraryRowsWithMetadata(
                excludeReservedLibraryIds(ids)
            );
            figma.ui.postMessage({
                type: 'libraryListUpdate',
                payload: [AUTO_CACHED_LIBRARY_ROW, ...rows],
            });
        } else {
            figma.notify('Failed to delete library.', { error: true });
        }
    } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : String(error);
        figma.notify(`Error deleting library: ${msg}`, { error: true });
    }
}

export async function handleAddLibrary(name: unknown): Promise<void> {
    if (typeof name !== 'string') return;
    try {
        const newLibraryId = await addLibrary(name);
        if (newLibraryId) {
            const ids = await getLibraryIds();
            const libraries = await buildSortedLibraryRowsWithMetadata(
                excludeReservedLibraryIds(ids)
            );
            await ensureConceptDataIsRead();
            const autoCachedConcepts = await getConceptsForLibrary('__auto_cached__');
            const fullList =
                autoCachedConcepts !== null && typeof autoCachedConcepts === 'object'
                    ? [AUTO_CACHED_LIBRARY_ROW, ...libraries]
                    : libraries;

            figma.ui.postMessage({
                type: 'dictionaryLibrariesResponse',
                libraries: fullList,
            });
            figma.ui.postMessage({ type: 'libraryListUpdate', payload: fullList });
            figma.ui.postMessage({ type: 'libraryListSimpleUpdate', payload: libraries });
            figma.ui.postMessage({
                type: 'libraryAdded',
                payload: { libraryId: newLibraryId, libraries: fullList },
            });
        } else {
            figma.notify('Failed to add library. A library with this name might already exist.', {
                error: true,
            });
        }
    } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : String(error);
        figma.notify(`Error adding library: ${msg}`, { error: true });
    }
}

export async function handleGetDictionaryLibraries(requestId?: unknown): Promise<void> {
    try {
        const normalLibraryIds = await getLibraryIds();
        const libraries = await buildSortedLibraryRowsWithMetadata(
            excludeAutoCachedId(normalLibraryIds)
        );
        await ensureConceptDataIsRead();
        const autoCachedConcepts = await getConceptsForLibrary('__auto_cached__');
        const finalLibraryList =
            autoCachedConcepts !== null && typeof autoCachedConcepts === 'object'
                ? [AUTO_CACHED_LIBRARY_ROW, ...libraries]
                : libraries;
        figma.ui.postMessage({
            type: 'dictionaryLibrariesResponse',
            libraries: finalLibraryList,
            requestId: requestId as string | undefined,
        });
    } catch {
        postDictionaryError(
            'Failed to load libraries for dictionary view.',
            requestId as string | undefined
        );
    }
}

export async function handleGetDictionaryConcepts(libraryId: unknown): Promise<void> {
    if (typeof libraryId !== 'string') return;
    try {
        const concepts = await getConceptsForLibrary(libraryId);
        figma.ui.postMessage({ type: 'dictionaryConceptsResponse', libraryId, concepts });
    } catch {
        postDictionaryError(`Failed to get concepts for library ${libraryId}`);
    }
}

export async function handleGetDictionaryLanguages(libraryId: unknown): Promise<void> {
    if (typeof libraryId !== 'string') return;
    try {
        const languages = await getLanguagesForLibrary(libraryId);
        figma.ui.postMessage({ type: 'dictionaryLanguagesResponse', libraryId, languages });
    } catch {
        postDictionaryError(`Failed to get languages for library ${libraryId}`);
    }
}

export async function handleAddOrUpdateConcept(msg: Record<string, unknown>): Promise<void> {
    const conceptLibId = msg.libraryId;
    if (typeof conceptLibId !== 'string') return;
    try {
        const conceptUUID = await addOrUpdateConcept(
            conceptLibId,
            (msg.langCodeA as string) || '',
            (msg.textA as string) || '',
            (msg.langCodeB as string) || '',
            (msg.textB as string) || ''
        );
        if (conceptUUID) {
            figma.ui.postMessage({ type: 'dictionaryUpdateResponse', success: true });
        } else {
            postDictionaryError('Failed to create or update concept.');
        }
    } catch (error: unknown) {
        const msgText = error instanceof Error ? error.message : String(error);
        postDictionaryError(`Error creating/updating concept: ${msgText}`);
    }
}

export async function handleUpdateTranslationInConcept(
    msg: Record<string, unknown>
): Promise<void> {
    const { libraryId, conceptUUID, langCode, translation } = msg;
    if (
        typeof libraryId !== 'string' ||
        typeof conceptUUID !== 'string' ||
        typeof langCode !== 'string' ||
        typeof translation !== 'string'
    ) {
        postDictionaryError('Invalid data for updating translation.');
        return;
    }
    try {
        const success = await updateTranslationInConcept(
            libraryId,
            conceptUUID,
            langCode,
            translation
        );
        if (success) {
            figma.ui.postMessage({ type: 'dictionaryUpdateResponse', success: true });
        } else {
            postDictionaryError('Failed to update translation.');
        }
    } catch (error: unknown) {
        const msgText = error instanceof Error ? error.message : String(error);
        postDictionaryError(`Error updating translation: ${msgText}`);
    }
}

export async function handleDeleteDictionaryConcept(msg: Record<string, unknown>): Promise<void> {
    const { libraryId, conceptUUID } = msg;
    if (typeof libraryId !== 'string' || typeof conceptUUID !== 'string') {
        postDictionaryError('Invalid data for deleting concept.');
        return;
    }
    try {
        const success = await deleteConcept(libraryId, conceptUUID);
        if (success) {
            figma.ui.postMessage({ type: 'dictionaryUpdateResponse', success: true });
        } else {
            postDictionaryError('Failed to delete concept.');
        }
    } catch (error: unknown) {
        const msgText = error instanceof Error ? error.message : String(error);
        postDictionaryError(`Error deleting concept: ${msgText}`);
    }
}

export async function handleDeleteDictionaryLanguageMsg(
    msg: Record<string, unknown>
): Promise<void> {
    const { libraryId, langCode } = msg;
    if (typeof libraryId === 'string' && typeof langCode === 'string') {
        await handleDeleteDictionaryLanguage(libraryId, langCode);
    } else {
        postDictionaryError('Invalid data for language deletion.');
    }
}

export async function handleExportDictionary(libraryId: unknown): Promise<void> {
    if (typeof libraryId !== 'string') {
        postDictionaryError('Missing library ID for export.');
        return;
    }
    try {
        const snapshot = await exportLibrarySnapshot(libraryId);
        if (!snapshot) {
            postDictionaryError('Failed to export library.');
            return;
        }
        figma.ui.postMessage({ type: 'dictionaryExportData', payload: snapshot });
    } catch (e: unknown) {
        const msg = e instanceof Error ? e.message : String(e);
        postDictionaryError(`Export failed: ${msg}`);
    }
}

export async function handleImportDictionary(msg: Record<string, unknown>): Promise<void> {
    const libraryId = msg.libraryId;
    const data = msg.data;
    if (typeof libraryId !== 'string' || !data || typeof data !== 'object') {
        postDictionaryError('Invalid import data.');
        return;
    }
    if (!validateDictionaryExportFile(data)) {
        postDictionaryError(
            'Invalid dictionary file: expected version 1 export with valid concepts (max 5000 entries).'
        );
        return;
    }
    try {
        const result = await importLibrarySnapshot(data, libraryId);
        figma.ui.postMessage({
            type: 'dictionaryImportResult',
            payload: { libraryId, ...result, success: true },
        });
        await handleGetDictionaryConcepts(libraryId);
        await handleGetDictionaryLanguages(libraryId);
    } catch (e: unknown) {
        const errMsg = e instanceof Error ? e.message : String(e);
        postDictionaryError(`Import failed: ${errMsg}`);
    }
}
