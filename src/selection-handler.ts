/// <reference types="@figma/plugin-typings" />

// --- Типы данных для состояния выбора ---

export interface SelectedNodeInfo {
    id: string;
    name: string;
    langCode?: string; // Код языка из имени узла, если есть
}

export type SelectionMode = 'single' | 'multi' | 'batch' | 'invalid' | 'none';

export interface SelectionState {
    mode: SelectionMode;
    nodes: SelectedNodeInfo[];
    reason?: string; // Причина для 'invalid' или 'none'
}

// Добавляем поле для передачи активного API
export interface UIStatePayload extends SelectionState {
    targetLang: string;
    apiChoice: string; // 'google', 'libre', 'mymemory'
}

// --- Вспомогательные функции ---

/**
 * Извлекает код языка вида /XX/ или /XX-YY/ из конца строки.
 * @param name Имя узла.
 * @returns Код языка или null.
 */
function extractLangCode(name: string): string | null {
    const langMatch = name.match(/\/([a-zA-Z]{2}(?:-[a-zA-Z]{2})?)\/$/);
    return langMatch ? langMatch[1].toLowerCase() : null;
}

const NON_TRANSLATABLE_TYPES = new Set([
    'RECTANGLE',
    'ELLIPSE',
    'LINE',
    'POLYGON',
    'STAR',
    'VECTOR',
    'BOOLEAN_OPERATION',
]);

function isTranslatableRoot(node: SceneNode): boolean {
    if (node.type === 'TEXT') return true;
    if (NON_TRANSLATABLE_TYPES.has(node.type)) return false;
    return 'children' in node;
}

function toNodeInfo(node: SceneNode): SelectedNodeInfo {
    const langCode = extractLangCode(node.name);
    return {
        id: node.id,
        name: node.name,
        langCode: langCode !== null ? langCode : undefined,
    };
}

/**
 * Анализирует текущее выделение в Figma.
 * @param selection Результат figma.currentPage.selection.
 * @returns Объект SelectionState, описывающий режим и данные.
 */
export function analyzeSelection(selection: readonly SceneNode[]): SelectionState {
    if (selection.length === 0) {
        return { mode: 'none', nodes: [], reason: 'No layers selected.' };
    }

    if (selection.length === 1) {
        const node = selection[0];
        if (!isTranslatableRoot(node)) {
            return {
                mode: 'invalid',
                nodes: [],
                reason: 'Selected layer cannot contain text.',
            };
        }
        const state: SelectionState = { mode: 'single', nodes: [toNodeInfo(node)] };
        console.log('[analyzeSelection] Result:', state.mode);
        return state;
    }

    // Множественное выделение
    const translatableNodes: SelectedNodeInfo[] = [];
    let nodesWithLangCode = 0;

    for (const node of selection) {
        if (!isTranslatableRoot(node)) continue;
        const info = toNodeInfo(node);
        translatableNodes.push(info);
        if (info.langCode) nodesWithLangCode++;
    }

    if (translatableNodes.length < 2) {
        if (translatableNodes.length === 1) {
            return { mode: 'single', nodes: translatableNodes };
        }
        return {
            mode: 'invalid',
            nodes: [],
            reason: 'Selection does not contain translatable layers (text or frames with text).',
        };
    }

    // Все слои с /XX/ в имени → multi (язык из имени каждого слоя)
    if (nodesWithLangCode === translatableNodes.length) {
        console.log('[analyzeSelection] Result: multi');
        return { mode: 'multi', nodes: translatableNodes };
    }

    // Иначе → batch (один целевой язык из UI)
    console.log('[analyzeSelection] Result: batch');
    return { mode: 'batch', nodes: translatableNodes };
}

/**
 * Отправляет текущее состояние выбора и настроек в UI.
 * @param state Результат analyzeSelection.
 * @param targetLang Язык, который должен быть выбран в UI.
 * @param apiChoice Текущий выбор API из DEV_API_CHOICE.
 */
export function sendUIState(state: SelectionState, targetLang: string, apiChoice: string): void {
    const messagePayload: UIStatePayload = Object.assign({}, state, {
        targetLang: targetLang,
        apiChoice: apiChoice,
    });

    console.log('[sendUIState] Sending state:', messagePayload.mode, messagePayload);
    figma.ui.postMessage({
        type: 'updateState',
        payload: messagePayload,
    });
}
