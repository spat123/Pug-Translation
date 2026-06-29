/// <reference types="@figma/plugin-typings" />

import type { TranslationApiChoice } from '../messages';
import {
    collectUniqueFontsFromNodes,
    preloadFonts,
    findAllTextNodes,
    type PreloadFontsResult,
} from '../figma-helpers';
import type { SelectedNodeInfo } from '../selection-handler';
import { translateTextNodeSegments } from './translate-segments';
import {
    postTranslationError,
    postTranslationComplete,
    postProgressUpdate,
    postMultiProgressUpdate,
} from '../plugin-messages';
import {
    throwIfTranslationCancelled,
    TranslationCancelledError,
} from './translation-cancel';

export interface SegmentTranslateOptions {
    targetLang: string;
    sourceLangForAPI: string;
    targetLibraryId: string | null;
    apiChoice: TranslationApiChoice;
    logPrefix?: string;
}

export interface NodeProcessResult {
    translated: number;
    skipped: number;
    errors: string[];
}

export function resolveRootNode(nodeInfo: SelectedNodeInfo): SceneNode | TextNode | null {
    const baseNode = figma.getNodeById(nodeInfo.id);
    if (!baseNode) return null;
    if (baseNode.type === 'TEXT') return baseNode;
    if ('children' in baseNode) return baseNode as SceneNode;
    return null;
}

export function getTextNodesForRoot(root: SceneNode | TextNode): TextNode[] {
    if (root.type === 'TEXT') return [root];
    return findAllTextNodes([root as SceneNode]);
}

export async function preloadFallbackMapForNodes(
    textNodes: TextNode[]
): Promise<Record<string, FontName>> {
    const uniqueFonts = collectUniqueFontsFromNodes(textNodes);
    if (uniqueFonts.length === 0) return {};
    const preload: PreloadFontsResult = await preloadFonts(uniqueFonts);
    return preload.fallbackMap || {};
}

export async function processTextNodes(
    textNodes: TextNode[],
    segmentOptions: SegmentTranslateOptions,
    fallbackMap: Record<string, FontName>,
    onProgress?: (index: number, total: number) => void
): Promise<NodeProcessResult> {
    let translated = 0;
    let skipped = 0;
    const errors: string[] = [];
    const total = textNodes.length;

    for (let i = 0; i < textNodes.length; i++) {
        throwIfTranslationCancelled();
        onProgress?.(i, total);
        const node = textNodes[i];
        try {
            const nodeResult = await translateTextNodeSegments(node, segmentOptions, fallbackMap);
            translated += nodeResult.translated;
            skipped += nodeResult.skipped;
            errors.push(...nodeResult.errors);
        } catch (error: unknown) {
            if (error instanceof TranslationCancelledError) throw error;
            const msg = error instanceof Error ? error.message : String(error);
            errors.push(`Error processing node ${node.name.substring(0, 20)}: ${msg}`);
            skipped++;
            if (msg.includes('HTTP error 429')) {
                errors.push('Rate limit likely exceeded. Stopping.');
                break;
            }
        }
    }

    onProgress?.(total, total);
    return { translated, skipped, errors };
}

export function finalizeSingleTranslation(
    translated: number,
    skipped: number,
    errors: string[]
): void {
    let notifyMessage = '';
    let notifyOptions: NotificationOptions = {};
    if (translated > 0) {
        notifyMessage = `Translated ${translated} layer(s).`;
        if (skipped > 0) notifyMessage += ` Skipped ${skipped}.`;
    } else if (skipped > 0) {
        notifyMessage = `Skipped ${skipped} layer(s). ${errors.length > 0 ? errors[0] : 'Check console.'}`;
        notifyOptions = { error: true };
    } else {
        notifyMessage = 'No translatable text found in the selection.';
    }
    figma.notify(notifyMessage, notifyOptions);

    if (errors.length > 0) {
        postTranslationError(errors.join('\n'));
    } else {
        postTranslationComplete();
    }
}

export function finalizeMultiOrBatchTranslation(
    translated: number,
    skipped: number,
    errors: string[],
    successLabel: string,
    errorJoiner: string = '\n-----\n'
): void {
    let notifyMessage = '';
    let notifyOptions: NotificationOptions = {};
    if (translated > 0) {
        notifyMessage = successLabel;
        if (skipped > 0) notifyMessage += ` Skipped ${skipped}.`;
    } else if (skipped > 0) {
        notifyMessage = `Skipped ${skipped} layer(s). ${errors.length > 0 ? 'Errors occurred.' : 'Check console.'}`;
        notifyOptions = { error: true };
    } else {
        notifyMessage = 'No translatable text found in the selection.';
    }
    figma.notify(notifyMessage, notifyOptions);

    if (errors.length > 0) {
        postTranslationError(errors.join(errorJoiner));
    } else {
        postTranslationComplete();
    }
}

export function handleTranslationCancelled(): void {
    figma.notify('Translation cancelled.');
    postTranslationComplete();
}

export { postProgressUpdate, postMultiProgressUpdate };
