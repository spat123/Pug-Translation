import { describe, expect, it } from 'vitest';
import { extractErrorMessage } from '../src/message-helpers';

describe('extractErrorMessage', () => {
    it('returns string payload as-is', () => {
        expect(extractErrorMessage('Translation failed')).toBe('Translation failed');
    });

    it('extracts nested error from object payload', () => {
        expect(extractErrorMessage({ error: 'Dictionary not found' })).toBe('Dictionary not found');
    });

    it('reads top-level error from rest', () => {
        expect(extractErrorMessage(null, { error: 'Network error' })).toBe('Network error');
    });

    it('falls back when payload is empty object', () => {
        expect(extractErrorMessage({})).toBe('An unknown error occurred.');
    });

    it('ignores whitespace-only strings', () => {
        expect(extractErrorMessage('   ')).toBe('An unknown error occurred.');
    });
});
