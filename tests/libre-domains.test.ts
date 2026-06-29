import { describe, expect, it } from 'vitest';
import { isLikelyAllowedLibreOrigin, normalizeLibreOrigin } from '../src/config/libre-domains';

describe('libre-domains', () => {
    it('normalizes URL to origin', () => {
        expect(normalizeLibreOrigin('https://translate.example.com/translate')).toBe(
            'https://translate.example.com'
        );
    });

    it('recognizes built-in hosts', () => {
        expect(isLikelyAllowedLibreOrigin('https://libretranslate.de')).toBe(true);
    });

    it('flags unknown self-hosted origins', () => {
        expect(isLikelyAllowedLibreOrigin('https://my-vps.example.com')).toBe(false);
    });
});
