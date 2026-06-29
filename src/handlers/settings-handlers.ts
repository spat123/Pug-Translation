import { analyzeSelection, sendUIState, type SelectionState } from '../selection-handler';
import {
    DEFAULT_TRANSLATION_API,
    isTranslationApiChoice,
    TRANSLATION_API_STORAGE_KEY,
    type TranslationApiChoice,
} from '../messages';
import {
    getAzureCredentials,
    saveAzureCredentials,
    maskAzureKey,
} from '../config/azure-credentials';
import {
    getLibreCredentials,
    saveLibreCredentials,
    maskLibreKey,
} from '../config/libre-credentials';
import { getMyMemoryEmail, saveMyMemoryEmail } from '../config/mymemory-storage';
import {
    estimateDictionaryStorageBytes,
    STORAGE_WARN_BYTES,
} from '../dictionary-storage';

export async function getSavedApiChoice(): Promise<TranslationApiChoice> {
    try {
        const saved = await figma.clientStorage.getAsync(TRANSLATION_API_STORAGE_KEY);
        if (isTranslationApiChoice(saved)) return saved;
    } catch (e) {
        console.error('[Settings] Error reading translation API choice:', e);
    }
    return DEFAULT_TRANSLATION_API;
}

export async function computeSuggestedTargetLang(selectionInfo: SelectionState): Promise<string> {
    let targetLang = 'en';
    let savedLang: string | undefined;
    try {
        savedLang = await figma.clientStorage.getAsync('lastTargetLanguage');
        if (savedLang) targetLang = savedLang;
    } catch (e) {
        console.error('[Settings] Error getting saved language:', e);
    }
    if (!savedLang && selectionInfo.mode === 'single' && selectionInfo.nodes[0]?.langCode) {
        const nodeLang = selectionInfo.nodes[0].langCode.toLowerCase();
        if (nodeLang === 'ru') targetLang = 'en';
        else if (nodeLang === 'en') targetLang = 'ru';
    }
    return targetLang;
}

export async function deliverSelectionStateToUI(): Promise<void> {
    const selectionInfo = await analyzeSelection(figma.currentPage.selection);
    const targetLang = await computeSuggestedTargetLang(selectionInfo);
    const apiChoice = await getSavedApiChoice();
    sendUIState(selectionInfo, targetLang, apiChoice);
}

export const USE_LIVE_RATES_STORAGE_KEY = 'useLiveRates';

export async function getUseLiveRates(): Promise<boolean> {
    try {
        const saved = await figma.clientStorage.getAsync(USE_LIVE_RATES_STORAGE_KEY);
        if (typeof saved === 'boolean') return saved;
    } catch (e) {
        console.error('[Settings] Error reading useLiveRates:', e);
    }
    return true;
}

export async function postAppSettingsToUI(): Promise<void> {
    const useLiveRates = await getUseLiveRates();
    const storageBytes = await estimateDictionaryStorageBytes();
    figma.ui.postMessage({
        type: 'appSettingsResponse',
        payload: {
            useLiveRates,
            storageBytes,
            storageWarn: storageBytes >= STORAGE_WARN_BYTES,
        },
    });
}

export async function postMyMemoryEmailToUI(): Promise<void> {
    const email = await getMyMemoryEmail();
    figma.ui.postMessage({
        type: 'myMemoryEmailResponse',
        payload: { email },
    });
}

export async function handleSaveMyMemoryEmail(email: unknown): Promise<void> {
    if (typeof email !== 'string') return;
    try {
        await saveMyMemoryEmail(email);
        await postMyMemoryEmailToUI();
        figma.notify('MyMemory contact email saved.');
    } catch (e) {
        console.error('[Settings] Error saving MyMemory email:', e);
    }
}

export async function handleSaveUseLiveRates(value: unknown): Promise<void> {
    if (typeof value !== 'boolean') return;
    try {
        await figma.clientStorage.setAsync(USE_LIVE_RATES_STORAGE_KEY, value);
    } catch (e) {
        console.error('[Settings] Error saving useLiveRates:', e);
    }
}

export async function handleUiReady(): Promise<void> {
    await deliverSelectionStateToUI();
    await postAzureCredentialsToUI();
    await postLibreCredentialsToUI();
    await postAppSettingsToUI();
    await postMyMemoryEmailToUI();
    try {
        const lastLang = await figma.clientStorage.getAsync('lastTargetLanguage');
        console.log('[Settings] uiReady, last language:', lastLang ?? '(none)');
    } catch (e) {
        console.error('[Settings] uiReady storage error:', e);
    }
}

export async function postAzureCredentialsToUI(): Promise<void> {
    const creds = await getAzureCredentials();
    figma.ui.postMessage({
        type: 'azureCredentialsResponse',
        payload: {
            region: creds.region,
            keyMasked: maskAzureKey(creds.key),
            configured: Boolean(creds.key && creds.region),
        },
    });
}

export async function handleSaveAzureCredentials(key: unknown, region: unknown): Promise<void> {
    if (typeof key !== 'string' || typeof region !== 'string') return;
    try {
        await saveAzureCredentials(key, region);
        await postAzureCredentialsToUI();
        figma.notify('Azure credentials saved.');
    } catch (e) {
        console.error('[Settings] Error saving Azure credentials:', e);
        figma.notify('Failed to save Azure credentials.', { error: true });
    }
}

export async function handleGetAzureCredentials(): Promise<void> {
    await postAzureCredentialsToUI();
}

export async function postLibreCredentialsToUI(): Promise<void> {
    const creds = await getLibreCredentials();
    figma.ui.postMessage({
        type: 'libreCredentialsResponse',
        payload: {
            baseUrl: creds.baseUrl,
            keyMasked: maskLibreKey(creds.apiKey),
            configured: Boolean(creds.apiKey),
        },
    });
}

export async function handleSaveLibreCredentials(apiKey: unknown, baseUrl: unknown): Promise<void> {
    if (typeof apiKey !== 'string' || typeof baseUrl !== 'string') return;
    try {
        await saveLibreCredentials(apiKey, baseUrl);
        await postLibreCredentialsToUI();
        figma.notify('LibreTranslate settings saved.');
    } catch (e) {
        console.error('[Settings] Error saving Libre credentials:', e);
        figma.notify('Failed to save LibreTranslate settings.', { error: true });
    }
}

export async function handleGetLibreCredentials(): Promise<void> {
    await postLibreCredentialsToUI();
}

export async function handleSaveLastLanguage(payload: unknown): Promise<void> {
    if (typeof payload !== 'string') return;
    try {
        await figma.clientStorage.setAsync('lastTargetLanguage', payload);
    } catch (e) {
        console.error('[Settings] Error saving last language:', e);
    }
}

export async function handleSaveTranslationApi(apiChoice: unknown): Promise<void> {
    if (!isTranslationApiChoice(apiChoice)) return;
    try {
        await figma.clientStorage.setAsync(TRANSLATION_API_STORAGE_KEY, apiChoice);
        console.log('[Settings] Saved translation API:', apiChoice);
    } catch (e) {
        console.error('[Settings] Error saving translation API:', e);
    }
}

export async function handleGetLastActiveLibraryId(
    key: unknown,
    requestId?: unknown
): Promise<void> {
    if (typeof key !== 'string') {
        figma.ui.postMessage({
            type: 'lastActiveLibraryIdResponse',
            value: null,
            error: 'Missing key in request',
            requestId: requestId as string | undefined,
        });
        return;
    }
    try {
        const lastId = await figma.clientStorage.getAsync(key);
        figma.ui.postMessage({
            type: 'lastActiveLibraryIdResponse',
            value: lastId ?? null,
            requestId: requestId as string | undefined,
        });
    } catch (e) {
        figma.ui.postMessage({
            type: 'lastActiveLibraryIdResponse',
            value: null,
            error: 'Failed to read setting',
            requestId: requestId as string | undefined,
        });
    }
}

export async function handleSaveLastActiveLibraryId(key: unknown, value: unknown): Promise<void> {
    if (typeof key !== 'string' || value === undefined) return;
    try {
        await figma.clientStorage.setAsync(key, value);
    } catch (e) {
        console.error('[Settings] Error saving clientStorage key:', key, e);
    }
}

export function handleResizeUI(payload: unknown): void {
    if (
        payload &&
        typeof payload === 'object' &&
        typeof (payload as { width?: unknown }).width === 'number' &&
        typeof (payload as { height?: unknown }).height === 'number'
    ) {
        const { width, height } = payload as { width: number; height: number };
        try {
            figma.ui.resize(width, height);
        } catch (e) {
            console.error('[Settings] Error resizing UI:', e);
        }
    }
}
