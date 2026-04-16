/// <reference types="@figma/plugin-typings" />

// --- Типы данных для состояния выбора ---

export interface SelectedNodeInfo {
    id: string;
    name: string;
    langCode?: string; // Код языка из имени узла, если есть
}

export type SelectionMode = 'single' | 'multi' | 'invalid' | 'none';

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
    return langMatch ? langMatch[1].toLowerCase() : null; // Приводим к нижнему регистру для единообразия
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
        const langCode = extractLangCode(node.name);
        const state: SelectionState = {
            mode: 'single',
            nodes: [{ id: node.id, name: node.name, langCode: langCode !== null ? langCode : undefined }],
        };
        console.log('[analyzeSelection] Result:', state.mode);
        return state;
    }

    // Случай множественного выделения
    const multiNodes: SelectedNodeInfo[] = [];
    let hasLangCodeCount = 0;

    for (const node of selection) {
        // Мульти-перевод пока работает только для узлов верхнего уровня,
        // которые могут иметь осмысленное имя с кодом языка (фреймы, группы, секции и т.д.)
        // Исключаем простые фигуры или текстовые узлы из множественного выбора для перевода
        if (node.type === 'RECTANGLE' || node.type === 'ELLIPSE' || node.type === 'LINE' || node.type === 'POLYGON' || node.type === 'STAR' || node.type === 'VECTOR' || node.type === 'TEXT') {
            continue;
        }

        const langCode = extractLangCode(node.name);
        multiNodes.push({ id: node.id, name: node.name, langCode: langCode !== null ? langCode : undefined });
        if (langCode) {
            hasLangCodeCount++;
        }
    }
    
    let finalState: SelectionState;
    if (multiNodes.length < 2) {
         if (multiNodes.length === 1) { 
            finalState = { mode: 'single', nodes: multiNodes };
         } else {
            finalState = { mode: 'invalid', nodes: [], reason: 'Selection does not contain valid nodes for multi-translation.' };
         }
    } else if (hasLangCodeCount === multiNodes.length) {
        finalState = { mode: 'multi', nodes: multiNodes };
    } else {
        finalState = { mode: 'invalid', nodes: [], reason: 'Not all selected nodes have a language code like /XX/ in their name.' };
    }
    
    console.log('[analyzeSelection] Result:', finalState.mode);
    return finalState;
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
        apiChoice: apiChoice
    });

    console.log('[sendUIState] Sending state:', messagePayload.mode, messagePayload);
    figma.ui.postMessage({ 
        type: 'updateState', 
        payload: messagePayload
    });
} 