import type { DictionaryExportFile } from '../dictionary-storage';

export const MAX_IMPORT_CONCEPTS = 5000;
export const MAX_IMPORT_JSON_CHARS = 5_000_000;

export function validateDictionaryExportFile(data: unknown): data is DictionaryExportFile {
    if (!data || typeof data !== 'object') return false;

    const root = data as Record<string, unknown>;
    if (root.version !== 1) return false;
    if (typeof root.exportedAt !== 'string') return false;

    const library = root.library;
    if (!library || typeof library !== 'object') return false;

    const lib = library as Record<string, unknown>;
    if (typeof lib.id !== 'string' || typeof lib.name !== 'string') return false;

    if (lib.languages !== undefined) {
        if (!Array.isArray(lib.languages)) return false;
        if (!lib.languages.every((l) => typeof l === 'string' && l.length > 0)) return false;
    }

    const concepts = lib.concepts;
    if (!concepts || typeof concepts !== 'object' || Array.isArray(concepts)) return false;

    const conceptEntries = Object.entries(concepts as Record<string, unknown>);
    if (conceptEntries.length > MAX_IMPORT_CONCEPTS) return false;

    for (const [uuid, translations] of conceptEntries) {
        if (typeof uuid !== 'string' || !uuid.trim()) return false;
        if (!translations || typeof translations !== 'object' || Array.isArray(translations)) {
            return false;
        }
        for (const value of Object.values(translations as Record<string, unknown>)) {
            if (typeof value !== 'string') return false;
        }
    }

    try {
        const size = JSON.stringify(data).length;
        if (size > MAX_IMPORT_JSON_CHARS) return false;
    } catch {
        return false;
    }

    return true;
}
