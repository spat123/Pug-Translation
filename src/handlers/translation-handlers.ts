import {
    startSingleTranslation,
    startMultiTranslation,
    startBatchTranslation,
} from '../translation/translation-manager';
import { requestTranslationCancel } from '../translation/translation-cancel';
import { isTranslationApiChoice } from '../messages';
import { getSavedApiChoice } from './settings-handlers';

async function persistUseLiveRates(flag: unknown): Promise<void> {
    try {
        await figma.clientStorage.setAsync('useLiveRates', !!flag);
    } catch (e) {
        console.error('[Translation] Failed to persist useLiveRates:', e);
    }
}

async function resolveApiChoice(
    explicit: unknown
): Promise<import('../messages').TranslationApiChoice> {
    if (isTranslationApiChoice(explicit)) return explicit;
    return getSavedApiChoice();
}

export async function handleTranslateSingle(payload: unknown): Promise<void> {
    if (!payload || typeof payload !== 'object') {
        figma.notify('Internal error: Invalid data for single translation.', { error: true });
        return;
    }
    const p = payload as Record<string, unknown>;
    if (!p.nodeInfo || !p.targetLang) {
        figma.notify('Internal error: Invalid data for single translation.', { error: true });
        return;
    }
    await persistUseLiveRates(p.useLiveRates);
    const apiChoice = await resolveApiChoice(p.apiChoice);
    await startSingleTranslation(
        p.nodeInfo as Parameters<typeof startSingleTranslation>[0],
        p.targetLang as string,
        (p.sourceLang as string) || 'auto',
        (p.targetLibraryId as string) || null,
        apiChoice
    );
}

export async function handleTranslateMulti(payload: unknown): Promise<void> {
    if (
        !payload ||
        typeof payload !== 'object' ||
        !Array.isArray((payload as { nodes?: unknown }).nodes)
    ) {
        figma.notify('Internal error: Invalid data for multi translation.', { error: true });
        return;
    }
    const p = payload as Record<string, unknown>;
    await persistUseLiveRates(p.useLiveRates);
    const apiChoice = await resolveApiChoice(p.apiChoice);
    await startMultiTranslation(
        p.nodes as Parameters<typeof startMultiTranslation>[0],
        'auto',
        (p.targetLibraryId as string) || null,
        apiChoice
    );
}

export async function handleTranslateBatch(payload: unknown): Promise<void> {
    if (
        !payload ||
        typeof payload !== 'object' ||
        !Array.isArray((payload as { nodes?: unknown }).nodes)
    ) {
        figma.notify('Internal error: Invalid data for batch translation.', { error: true });
        return;
    }
    const p = payload as Record<string, unknown>;
    if (!p.targetLang) {
        figma.notify('Internal error: Missing target language.', { error: true });
        return;
    }
    await persistUseLiveRates(p.useLiveRates);
    const apiChoice = await resolveApiChoice(p.apiChoice);
    await startBatchTranslation(
        p.nodes as Parameters<typeof startBatchTranslation>[0],
        p.targetLang as string,
        (p.sourceLang as string) || 'auto',
        (p.targetLibraryId as string) || null,
        apiChoice
    );
}

export async function handleCancelTranslation(): Promise<void> {
    requestTranslationCancel();
}

export async function handleRefreshExchangeRates(): Promise<void> {
    try {
        const ratesModule = await import('../exchange-rates');
        await ratesModule.refreshRates();
        figma.ui.postMessage({ type: 'exchangeRatesRefreshed', payload: { success: true } });
    } catch (e) {
        figma.ui.postMessage({
            type: 'exchangeRatesRefreshed',
            payload: { success: false, error: String(e) },
        });
    }
}
