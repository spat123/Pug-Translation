import { describe, expect, it } from 'vitest';
import {
    validateDictionaryExportFile,
    MAX_IMPORT_CONCEPTS,
} from '../src/dictionary/validate-export';

describe('validateDictionaryExportFile', () => {
    const valid = {
        version: 1 as const,
        exportedAt: '2026-01-01T00:00:00.000Z',
        library: {
            id: 'lib_1',
            name: 'Test',
            languages: ['en', 'ru'],
            concepts: {
                cpt_1: { en: 'Hello', ru: 'Привет' },
            },
        },
    };

    it('accepts a valid export file', () => {
        expect(validateDictionaryExportFile(valid)).toBe(true);
    });

    it('rejects wrong version', () => {
        expect(validateDictionaryExportFile({ ...valid, version: 2 })).toBe(false);
    });

    it('rejects non-string translation values', () => {
        expect(
            validateDictionaryExportFile({
                ...valid,
                library: {
                    ...valid.library,
                    concepts: { cpt_1: { en: 123 } },
                },
            })
        ).toBe(false);
    });

    it('rejects too many concepts', () => {
        const concepts: Record<string, { en: string }> = {};
        for (let i = 0; i < MAX_IMPORT_CONCEPTS + 1; i++) {
            concepts[`cpt_${i}`] = { en: `text ${i}` };
        }
        expect(
            validateDictionaryExportFile({
                ...valid,
                library: { ...valid.library, concepts },
            })
        ).toBe(false);
    });

    it('rejects null payload', () => {
        expect(validateDictionaryExportFile(null)).toBe(false);
    });
});
