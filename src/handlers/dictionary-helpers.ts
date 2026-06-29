import { getLibraryIds, getLibraryMetadata, getLibraryNameInternal } from '../dictionary-storage';

export const AUTO_CACHED_LIBRARY_ROW = { id: '__auto_cached__', name: 'Auto-Cached' } as const;

export function excludeReservedLibraryIds(ids: readonly string[]): string[] {
    return ids.filter((id) => id !== '__auto_cached__' && id !== '_library_names_');
}

export function excludeAutoCachedId(ids: readonly string[]): string[] {
    return ids.filter((id) => id !== '__auto_cached__');
}

export async function resolveLibraryDisplayNameByInternalLookup(id: string): Promise<string> {
    const name = await getLibraryNameInternal(id);
    return name || id;
}

export async function buildSortedLibraryRowsWithInternalNames(
    ids: string[]
): Promise<{ id: string; name: string }[]> {
    const rows = await Promise.all(
        ids.map(async (id) => ({ id, name: await resolveLibraryDisplayNameByInternalLookup(id) }))
    );
    rows.sort((a, b) => a.name.localeCompare(b.name));
    return rows;
}

export async function buildSortedLibraryRowsWithMetadata(
    ids: string[]
): Promise<{ id: string; name: string }[]> {
    const rows = await Promise.all(
        ids.map(async (id) => ({ id, name: (await getLibraryMetadata(id))?.name || id }))
    );
    rows.sort((a, b) => a.name.localeCompare(b.name));
    return rows;
}

export async function buildSimpleLibraryList(): Promise<{ id: string; name: string }[]> {
    const ids = await getLibraryIds();
    const rows = await Promise.all(
        ids.map(async (id) => ({
            id,
            name: (await getLibraryMetadata(id))?.name || id,
        }))
    );
    rows.sort((a, b) => a.name.localeCompare(b.name));
    return rows;
}
