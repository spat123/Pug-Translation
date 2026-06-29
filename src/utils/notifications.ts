import { notification } from 'antd';

const DEFAULT_DURATION = 2.5; // секунды
const ERROR_DURATION = 4; // секунды
const PLACEMENT = 'bottomRight'; // Позиция уведомлений

/**
 * Показывает уведомление об успехе.
 */
export function showSuccessNotification(message: string): void {
    notification.success({
        message,
        duration: DEFAULT_DURATION,
        placement: PLACEMENT,
    });
}

/**
 * Показывает уведомление об ошибке.
 */
export function showErrorNotification(message: string): void {
    notification.error({
        message,
        duration: ERROR_DURATION,
        placement: PLACEMENT,
    });
}

// Можно добавить другие типы уведомлений (info, warning) при необходимости
