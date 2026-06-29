import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
    restoreCapitalization,
    restoreCaseIfOnlyCaseOrSpaceChanged,
    convertCurrenciesInText,
} from '../src/heuristics';

vi.mock('../src/exchange-rates', () => ({
    getUsdPerUnit: vi.fn(async () => ({
        usd: 1,
        eur: 0.92,
        rub: 0.011,
        kzt: 0.0019,
        gbp: 1.27,
        ron: 0.22,
    })),
}));

describe('restoreCaseIfOnlyCaseOrSpaceChanged', () => {
    it('returns original when only case differs', () => {
        expect(restoreCaseIfOnlyCaseOrSpaceChanged('Hello', 'hello')).toBe('Hello');
    });

    it('returns original when only spaces differ', () => {
        expect(restoreCaseIfOnlyCaseOrSpaceChanged('100 000', '100000')).toBe('100 000');
    });

    it('returns null when text meaningfully changed', () => {
        expect(restoreCaseIfOnlyCaseOrSpaceChanged('Hello', 'Привет')).toBeNull();
    });
});

describe('restoreCapitalization', () => {
    it('preserves ALL CAPS acronyms from source', () => {
        const result = restoreCapitalization('Open API docs', 'open api docs');
        expect(result).toContain('API');
    });

    it('returns translation unchanged when no special words found', () => {
        expect(restoreCapitalization('hello world', 'hola mundo')).toBe('hola mundo');
    });
});

describe('convertCurrenciesInText', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('converts ruble amounts when target language is English', async () => {
        const result = await convertCurrenciesInText('До 100 000 ₽', 'en');
        expect(result).not.toBeNull();
        expect(result).toMatch(/\$|USD/);
    });

    it('returns null when no currency found', async () => {
        expect(await convertCurrenciesInText('Без суммы', 'en')).toBeNull();
    });
});
