/// <reference types="@figma/plugin-typings" />

import { findAllTextNodes } from '../figma-helpers';
import { SelectedNodeInfo } from '../selection-handler';
import { DEV_API_CHOICE, type TranslationApiChoice } from './translation-api';
import {
    resetTranslationCancel,
    throwIfTranslationCancelled,
    TranslationCancelledError,
} from './translation-cancel';
import {
    getTextNodesForRoot,
    preloadFallbackMapForNodes,
    processTextNodes,
    finalizeSingleTranslation,
    finalizeMultiOrBatchTranslation,
    handleTranslationCancelled,
    postProgressUpdate,
    postMultiProgressUpdate,
    resolveRootNode,
} from './translation-run-helpers';
import { postTranslationError, postTranslationComplete } from '../plugin-messages';

export { DEV_API_CHOICE };
export type { TranslationApiChoice };

export async function startSingleTranslation(
    nodeInfo: SelectedNodeInfo,
    targetLang: string,
    sourceLangForAPI: string = 'auto',
    targetLibraryId: string | null = null,
    apiChoice: TranslationApiChoice = DEV_API_CHOICE
): Promise<void> {
    resetTranslationCancel();
    const mainNode = resolveRootNode(nodeInfo);
    if (!mainNode) {
        figma.notify(`Error: Could not find node ${nodeInfo.name}`, { error: true });
        postTranslationError(`Node ${nodeInfo.name} not found.`);
        return;
    }

    try {
        const textNodes =
            mainNode.type === 'TEXT' ? [mainNode] : findAllTextNodes([mainNode as SceneNode]);
        if (textNodes.length === 0) {
            figma.notify('No text layers found in the selection.');
            postTranslationComplete();
            return;
        }

        postProgressUpdate(0, textNodes.length);
        const fallbackMap = await preloadFallbackMapForNodes(textNodes);
        const result = await processTextNodes(
            textNodes,
            { targetLang, sourceLangForAPI, targetLibraryId, apiChoice },
            fallbackMap,
            (i, total) => postProgressUpdate(i, total)
        );
        finalizeSingleTranslation(result.translated, result.skipped, result.errors);
    } catch (error: unknown) {
        if (error instanceof TranslationCancelledError) {
            handleTranslationCancelled();
            return;
        }
        const errorMsg = `Translation failed: ${error instanceof Error ? error.message : 'Unknown error'}`;
        figma.notify(errorMsg, { error: true });
        postTranslationError(errorMsg);
    }
}

export async function startMultiTranslation(
    nodes: SelectedNodeInfo[],
    sourceLangForAPI: string = 'auto',
    targetLibraryId: string | null = null,
    apiChoice: TranslationApiChoice = DEV_API_CHOICE
): Promise<void> {
    resetTranslationCancel();
    const validMainNodes: Array<{ info: SelectedNodeInfo; root: SceneNode | TextNode }> = [];
    const overallErrors: string[] = [];
    let overallSkipped = 0;

    for (const nodeInfo of nodes) {
        const root = resolveRootNode(nodeInfo);
        if (!root || !nodeInfo.langCode) {
            overallSkipped++;
            overallErrors.push(
                `Skipping invalid node: ${nodeInfo.name} (not found, cannot contain text, or missing /XX/)`
            );
            continue;
        }
        validMainNodes.push({ info: nodeInfo, root });
    }

    if (validMainNodes.length === 0) {
        figma.notify(
            'No valid nodes found for multi-translation (check names for /XX/ target language).',
            { error: true }
        );
        postTranslationComplete();
        return;
    }

    try {
        const allTextNodesFlat = validMainNodes.flatMap(({ root }) => getTextNodesForRoot(root));
        if (allTextNodesFlat.length === 0) {
            figma.notify('No text layers found within the valid selection.');
            postTranslationComplete();
            return;
        }

        const globalFallbackMap = await preloadFallbackMapForNodes(allTextNodesFlat);
        let overallTranslated = 0;
        const totalMainNodes = validMainNodes.length;
        let processedMainNodes = 0;

        postMultiProgressUpdate(0, totalMainNodes);

        for (const { info, root } of validMainNodes) {
            throwIfTranslationCancelled();
            processedMainNodes++;
            const targetLang = info.langCode!;
            postMultiProgressUpdate(processedMainNodes - 1, totalMainNodes, info.name);

            const textNodes = getTextNodesForRoot(root);
            const itemResult = await processTextNodes(
                textNodes,
                {
                    targetLang,
                    sourceLangForAPI,
                    targetLibraryId,
                    apiChoice,
                    logPrefix: '[Multi]',
                },
                globalFallbackMap
            );

            overallTranslated += itemResult.translated;
            overallSkipped += itemResult.skipped;
            if (itemResult.errors.length > 0) {
                overallErrors.push(
                    `Item ${root.name.substring(0, 15)}: ${itemResult.errors.join('\n  ')}`
                );
            }
            postMultiProgressUpdate(processedMainNodes, totalMainNodes);
        }

        finalizeMultiOrBatchTranslation(
            overallTranslated,
            overallSkipped,
            overallErrors,
            `Multi-translated ${overallTranslated} sub-layer(s) across ${processedMainNodes} item(s).`
        );
    } catch (error: unknown) {
        if (error instanceof TranslationCancelledError) {
            handleTranslationCancelled();
            return;
        }
        const errorMsg = `Multi-translation failed: ${error instanceof Error ? error.message : 'Unknown error'}`;
        figma.notify(errorMsg, { error: true });
        postTranslationError(errorMsg);
    }
}

export async function startBatchTranslation(
    nodes: SelectedNodeInfo[],
    targetLang: string,
    sourceLangForAPI: string = 'auto',
    targetLibraryId: string | null = null,
    apiChoice: TranslationApiChoice = DEV_API_CHOICE
): Promise<void> {
    resetTranslationCancel();
    const validRoots: Array<{ info: SelectedNodeInfo; root: SceneNode | TextNode }> = [];
    const overallErrors: string[] = [];
    let overallSkipped = 0;

    for (const nodeInfo of nodes) {
        const root = resolveRootNode(nodeInfo);
        if (!root) {
            overallSkipped++;
            overallErrors.push(`Skipping ${nodeInfo.name}: not found or not translatable.`);
            continue;
        }
        validRoots.push({ info: nodeInfo, root });
    }

    if (validRoots.length === 0) {
        figma.notify('No translatable layers in selection.', { error: true });
        postTranslationComplete();
        return;
    }

    try {
        const allTextNodesFlat = validRoots.flatMap(({ root }) => getTextNodesForRoot(root));
        if (allTextNodesFlat.length === 0) {
            figma.notify('No text layers found in selection.');
            postTranslationComplete();
            return;
        }

        const globalFallbackMap = await preloadFallbackMapForNodes(allTextNodesFlat);
        const segmentOptions = {
            targetLang,
            sourceLangForAPI,
            targetLibraryId,
            apiChoice,
            logPrefix: '[Batch]',
        };

        let overallTranslated = 0;
        const totalMainNodes = validRoots.length;
        let processedMainNodes = 0;

        postMultiProgressUpdate(0, totalMainNodes);

        for (const { info, root } of validRoots) {
            throwIfTranslationCancelled();
            processedMainNodes++;
            postMultiProgressUpdate(processedMainNodes - 1, totalMainNodes, info.name);

            const itemResult = await processTextNodes(
                getTextNodesForRoot(root),
                segmentOptions,
                globalFallbackMap
            );

            overallTranslated += itemResult.translated;
            overallSkipped += itemResult.skipped;
            if (itemResult.errors.length > 0) {
                overallErrors.push(`${info.name.substring(0, 15)}: ${itemResult.errors.join('; ')}`);
            }
            postMultiProgressUpdate(processedMainNodes, totalMainNodes);
        }

        finalizeMultiOrBatchTranslation(
            overallTranslated,
            overallSkipped,
            overallErrors,
            `Translated ${overallTranslated} text layer(s) in ${validRoots.length} item(s).`,
            '\n'
        );
    } catch (error: unknown) {
        if (error instanceof TranslationCancelledError) {
            handleTranslationCancelled();
            return;
        }
        const errorMsg = `Batch translation failed: ${error instanceof Error ? error.message : 'Unknown error'}`;
        figma.notify(errorMsg, { error: true });
        postTranslationError(errorMsg);
    }
}
