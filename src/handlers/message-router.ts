import {
    handleUiReady,
    handleSaveLastLanguage,
    handleSaveTranslationApi,
    handleSaveAzureCredentials,
    handleGetAzureCredentials,
    handleSaveLibreCredentials,
    handleGetLibreCredentials,
    handleSaveUseLiveRates,
    handleSaveMyMemoryEmail,
    handleGetLastActiveLibraryId,
    handleSaveLastActiveLibraryId,
    handleResizeUI,
    deliverSelectionStateToUI,
} from './settings-handlers';
import {
    handleTranslateSingle,
    handleTranslateMulti,
    handleTranslateBatch,
    handleCancelTranslation,
    handleRefreshExchangeRates,
} from './translation-handlers';
import {
    handleGetLibraryListSimple,
    handleAddDictionaryLanguage,
    handleUpdateLibraryList,
    handleDeleteLibrary,
    handleAddLibrary,
    handleGetDictionaryLibraries,
    handleGetDictionaryConcepts,
    handleGetDictionaryLanguages,
    handleAddOrUpdateConcept,
    handleUpdateTranslationInConcept,
    handleDeleteDictionaryConcept,
    handleDeleteDictionaryLanguageMsg,
    handleExportDictionary,
    handleImportDictionary,
} from './dictionary-handlers';

type IncomingMessage = Record<string, unknown> & { type: string };

export async function routePluginMessage(msg: IncomingMessage): Promise<void> {
    switch (msg.type) {
        case 'uiReady':
            setTimeout(() => void handleUiReady(), 100);
            break;
        case 'refreshExchangeRates':
            await handleRefreshExchangeRates();
            break;
        case 'saveLastLanguage':
            await handleSaveLastLanguage(msg.payload);
            break;
        case 'saveTranslationApi':
            await handleSaveTranslationApi(msg.apiChoice);
            break;
        case 'saveAzureCredentials':
            await handleSaveAzureCredentials(msg.key, msg.region);
            break;
        case 'getAzureCredentials':
            await handleGetAzureCredentials();
            break;
        case 'saveLibreCredentials':
            await handleSaveLibreCredentials(msg.apiKey, msg.baseUrl);
            break;
        case 'getLibreCredentials':
            await handleGetLibreCredentials();
            break;
        case 'saveUseLiveRates':
            await handleSaveUseLiveRates(msg.value);
            break;
        case 'saveMyMemoryEmail':
            await handleSaveMyMemoryEmail(msg.email);
            break;
        case 'getLastActiveLibraryId':
            await handleGetLastActiveLibraryId(msg.key, msg.requestId);
            break;
        case 'saveLastActiveLibraryId':
            await handleSaveLastActiveLibraryId(msg.key, msg.value);
            break;
        case 'translateSingle':
            await handleTranslateSingle(msg.payload);
            break;
        case 'translateMulti':
            await handleTranslateMulti(msg.payload);
            break;
        case 'translateBatch':
            await handleTranslateBatch(msg.payload);
            break;
        case 'cancelTranslation':
            await handleCancelTranslation();
            break;
        case 'resizeUI':
            handleResizeUI(msg.payload);
            break;
        case 'getLibraryListSimple':
            await handleGetLibraryListSimple();
            break;
        case 'addDictionaryLanguage':
            await handleAddDictionaryLanguage(msg.libraryId, msg.langCode);
            break;
        case 'updateLibraryList':
            await handleUpdateLibraryList(msg.libraries);
            break;
        case 'deleteLibrary':
            await handleDeleteLibrary(msg.libraryId);
            break;
        case 'addLibrary':
            await handleAddLibrary(msg.name);
            break;
        case 'getDictionaryLibraries':
            await handleGetDictionaryLibraries(msg.requestId);
            break;
        case 'getDictionaryConcepts':
            await handleGetDictionaryConcepts(msg.libraryId);
            break;
        case 'getDictionaryLanguages':
            await handleGetDictionaryLanguages(msg.libraryId);
            break;
        case 'addOrUpdateConcept':
            await handleAddOrUpdateConcept(msg);
            break;
        case 'updateTranslationInConcept':
            await handleUpdateTranslationInConcept(msg);
            break;
        case 'deleteDictionaryConcept':
            await handleDeleteDictionaryConcept(msg);
            break;
        case 'deleteDictionaryLanguage':
            await handleDeleteDictionaryLanguageMsg(msg);
            break;
        case 'exportDictionary':
            await handleExportDictionary(msg.libraryId);
            break;
        case 'importDictionary':
            await handleImportDictionary(msg);
            break;
        default:
            console.warn(`[Code] Unknown message type: ${msg.type}`);
    }
}

export { deliverSelectionStateToUI };
