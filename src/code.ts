/// <reference types="@figma/plugin-typings" />

import { TRANSLATOR_UI_SIZE } from './config/ui-sizes';
import { deliverSelectionStateToUI, routePluginMessage } from './handlers/message-router';
import { flushAllStorage } from './dictionary-storage';

figma.showUI(__html__, { width: TRANSLATOR_UI_SIZE.width, height: TRANSLATOR_UI_SIZE.height });

figma.on('close', () => {
    void flushAllStorage();
});

let selectionAnalysisTimer: ReturnType<typeof setTimeout> | null = null;
const ANALYSIS_DELAY = 300;

const analyzeAndSendState = () => {
    if (selectionAnalysisTimer) clearTimeout(selectionAnalysisTimer);
    selectionAnalysisTimer = setTimeout(async () => {
        await deliverSelectionStateToUI();
        selectionAnalysisTimer = null;
    }, ANALYSIS_DELAY);
};

figma.on('selectionchange', analyzeAndSendState);

figma.ui.onmessage = async (msg: { type: string; payload?: unknown }) => {
    await routePluginMessage(msg as Record<string, unknown> & { type: string });
};
