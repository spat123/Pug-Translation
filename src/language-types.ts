import type { CSSProperties } from 'react';

/** Опция языка для селектов перевода и словаря */
export interface LanguageOption {
    code: string;
    name: string;
    style?: CSSProperties;
}
