import { describe, expect, it } from 'vitest';
import { analyzeSelection } from '../src/selection-handler';

function mockNode(id: string, name: string, type: string): SceneNode {
    const base = { id, name, type };
    if (type === 'FRAME' || type === 'GROUP') {
        return { ...base, children: [] } as SceneNode;
    }
    return base as SceneNode;
}

describe('analyzeSelection', () => {
    it('returns none for empty selection', () => {
        expect(analyzeSelection([])).toEqual({
            mode: 'none',
            nodes: [],
            reason: 'No layers selected.',
        });
    });

    it('returns single for one text layer', () => {
        const result = analyzeSelection([mockNode('1', 'Title/en/', 'TEXT')]);
        expect(result.mode).toBe('single');
        expect(result.nodes).toHaveLength(1);
        expect(result.nodes[0].langCode).toBe('en');
    });

    it('returns invalid for non-translatable layer', () => {
        const result = analyzeSelection([mockNode('1', 'Box', 'RECTANGLE')]);
        expect(result.mode).toBe('invalid');
    });

    it('returns multi when all layers have /XX/ suffix', () => {
        const result = analyzeSelection([
            mockNode('1', 'Card/en/', 'FRAME'),
            mockNode('2', 'Card/ru/', 'FRAME'),
        ]);
        expect(result.mode).toBe('multi');
        expect(result.nodes.map((n) => n.langCode)).toEqual(['en', 'ru']);
    });

    it('returns batch when layers lack language suffixes', () => {
        const result = analyzeSelection([
            mockNode('1', 'Headline', 'TEXT'),
            mockNode('2', 'Subtitle', 'TEXT'),
        ]);
        expect(result.mode).toBe('batch');
    });

    it('returns batch when only some layers have language suffix', () => {
        const result = analyzeSelection([
            mockNode('1', 'Card/en/', 'FRAME'),
            mockNode('2', 'Card', 'FRAME'),
        ]);
        expect(result.mode).toBe('batch');
    });

    it('supports BCP47 codes like zh-CN in layer names', () => {
        const result = analyzeSelection([mockNode('1', 'Label/zh-CN/', 'TEXT')]);
        expect(result.nodes[0].langCode).toBe('zh-cn');
    });
});
