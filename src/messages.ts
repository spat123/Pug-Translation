import type { SelectedNodeInfo } from './selection-handler';

export type TranslationApiChoice = 'google' | 'azure' | 'libre' | 'mymemory';

/** Сообщения UI → plugin */
export type UiToPluginMessage =
    | { type: 'uiReady' }
    | { type: 'refreshExchangeRates' }
    | { type: 'saveLastLanguage'; payload: string }
    | { type: 'saveTranslationApi'; apiChoice: TranslationApiChoice }
    | { type: 'saveAzureCredentials'; key: string; region: string }
    | { type: 'getAzureCredentials' }
    | { type: 'saveLibreCredentials'; apiKey: string; baseUrl: string }
    | { type: 'saveUseLiveRates'; value: boolean }
    | { type: 'saveMyMemoryEmail'; email: string }
    | { type: 'getLastActiveLibraryId'; key: string; requestId?: string }
    | { type: 'saveLastActiveLibraryId'; key: string; value: string | null }
    | {
          type: 'translateSingle';
          payload: {
              nodeInfo: SelectedNodeInfo;
              targetLang: string;
              sourceLang?: string;
              targetLibraryId?: string;
              useLiveRates?: boolean;
              apiChoice?: TranslationApiChoice;
          };
      }
    | {
          type: 'translateBatch';
          payload: {
              nodes: SelectedNodeInfo[];
              targetLang: string;
              sourceLang?: string;
              targetLibraryId?: string;
              useLiveRates?: boolean;
              apiChoice?: TranslationApiChoice;
          };
      }
    | { type: 'resizeUI'; payload: { width: number; height: number } }
    | { type: 'getLibraryListSimple' }
    | { type: 'getDictionaryLibraries'; requestId?: string }
    | { type: 'getDictionaryConcepts'; libraryId: string }
    | { type: 'getDictionaryLanguages'; libraryId: string }
    | { type: 'addLibrary'; name: string }
    | { type: 'deleteLibrary'; libraryId: string }
    | { type: 'updateLibraryList'; libraries: { id: string; name: string }[] }
    | { type: 'addDictionaryLanguage'; libraryId: string; langCode: string }
    | {
          type: 'addOrUpdateConcept';
          libraryId: string;
          langCodeA?: string;
          textA?: string;
          langCodeB?: string;
          textB?: string;
      }
    | {
          type: 'updateTranslationInConcept';
          libraryId: string;
          conceptUUID: string;
          langCode: string;
          translation: string;
      }
    | { type: 'deleteDictionaryConcept'; libraryId: string; conceptUUID: string }
    | { type: 'deleteDictionaryLanguage'; libraryId: string; langCode: string }
    | { type: 'cancelTranslation' }
    | { type: 'exportDictionary'; libraryId: string }
    | { type: 'importDictionary'; libraryId: string; data: unknown }
    | { type: 'getLibreCredentials' }
    | {
          type: 'translateMulti';
          payload: {
              nodes: SelectedNodeInfo[];
              targetLibraryId?: string;
              useLiveRates?: boolean;
              apiChoice?: TranslationApiChoice;
          };
      };

/** Сообщения plugin → UI */
export type PluginToUiMessage =
    | { type: 'updateState'; payload: Record<string, unknown> }
    | { type: 'progressUpdate'; payload: { processed: number; total: number } }
    | {
          type: 'multiProgressUpdate';
          payload: { mainProcessed: number; mainTotal: number; currentNodeName?: string };
      }
    | { type: 'translationError'; payload: string }
    | { type: 'translationComplete' }
    | {
          type: 'azureCredentialsResponse';
          payload: { region: string; keyMasked: string; configured: boolean };
      }
    | {
          type: 'libreCredentialsResponse';
          payload: { baseUrl: string; keyMasked: string; configured: boolean };
      }
    | { type: 'appSettingsResponse'; payload: { useLiveRates: boolean; storageBytes?: number; storageWarn?: boolean } }
    | { type: 'myMemoryEmailResponse'; payload: { email: string } }
    | { type: 'dictionaryExportData'; payload: unknown }
    | {
          type: 'dictionaryImportResult';
          payload: { libraryId: string; imported?: number; skipped?: number; success: boolean };
      }
    | { type: 'exchangeRatesRefreshed'; payload: { success: boolean; error?: string } }
    | { type: 'libraryListSimpleUpdate'; payload: { id: string; name: string }[] }
    | { type: 'libraryListUpdate'; payload: { id: string; name: string }[] }
    | {
          type: 'libraryAdded';
          payload: { libraryId: string; libraries: { id: string; name: string }[] };
      }
    | {
          type: 'lastActiveLibraryIdResponse';
          value: string | null;
          requestId?: string;
          error?: string;
      }
    | {
          type: 'dictionaryLibrariesResponse';
          libraries: { id: string; name: string }[];
          requestId?: string;
      }
    | { type: 'dictionaryConceptsResponse'; libraryId: string; concepts: Record<string, unknown> }
    | { type: 'dictionaryLanguagesResponse'; libraryId: string; languages: string[] }
    | { type: 'dictionaryUpdateResponse'; success: boolean; error?: string }
    | { type: 'dictionaryError'; payload?: string; error?: string; requestId?: string }
    | {
          type: 'libraryDataUpdate';
          payload: { libraryId: string; concepts: Record<string, unknown>; langs: string[] };
      };

export function isTranslationApiChoice(value: unknown): value is TranslationApiChoice {
    return value === 'google' || value === 'azure' || value === 'libre' || value === 'mymemory';
}

export const DEFAULT_TRANSLATION_API: TranslationApiChoice = 'google';
export const TRANSLATION_API_STORAGE_KEY = 'translationApiChoice';
