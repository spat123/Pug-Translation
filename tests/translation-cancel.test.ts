import { describe, expect, it } from 'vitest';
import { TranslationCancelledError } from '../src/translation/translation-cancel';

describe('TranslationCancelledError', () => {
    it('has stable name for instanceof checks', () => {
        const err = new TranslationCancelledError();
        expect(err).toBeInstanceOf(TranslationCancelledError);
        expect(err.message).toContain('cancelled');
    });
});
