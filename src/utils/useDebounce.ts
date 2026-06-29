import { useState, useEffect } from 'react';

/**
 * Custom hook that debounces a value.
 * @param value The value to debounce.
 * @param delay The debounce delay in milliseconds.
 * @returns The debounced value.
 */
export function useDebounce<T>(value: T, delay: number): T {
    // Состояние для хранения "отложенного" значения
    const [debouncedValue, setDebouncedValue] = useState<T>(value);

    useEffect(() => {
        // Устанавливаем таймер, который обновит состояние
        // только после того, как `delay` мс пройдет без изменений `value`
        const handler = setTimeout(() => {
            setDebouncedValue(value);
        }, delay);

        // Очищаем таймер при каждом изменении `value` или `delay`,
        // или при размонтировании компонента.
        // Это гарантирует, что значение обновится только после паузы.
        return () => {
            clearTimeout(handler);
        };
    }, [value, delay]); // Перезапускаем эффект только если value или delay изменились

    return debouncedValue;
}
