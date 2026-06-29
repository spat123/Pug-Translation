import { describe, expect, it } from 'vitest';
import { formatErrorDetail } from '../src/utils/format-error';

describe('formatErrorDetail', () => {
    it('returns strings unchanged', () => {
        expect(formatErrorDetail('Rate limit')).toBe('Rate limit');
    });

    it('never returns [object Object] for nested errors', () => {
        const detail = formatErrorDetail({ error: { message: 'API key required' } });
        expect(detail).toContain('API key required');
        expect(detail).not.toContain('[object Object]');
    });

    it('formats Error instances', () => {
        expect(formatErrorDetail(new Error('boom'))).toBe('boom');
    });
});
