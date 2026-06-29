import type { UiToPluginMessage } from '../messages';

/** Единая точка отправки сообщений из UI iframe в plugin. */
export function postToPlugin(message: UiToPluginMessage): void {
    parent.postMessage({ pluginMessage: message }, '*');
}

/** Обратная совместимость: postMessage(type, spreadFields). */
export function postMessageLegacy(type: string, fields?: Record<string, unknown>): void {
    parent.postMessage({ pluginMessage: { type, ...fields } }, '*');
}
