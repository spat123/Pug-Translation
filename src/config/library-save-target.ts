/** Sentinel value: do not read from or write to any dictionary library. */
export const NO_LIBRARY_SAVE_ID = '__no_save__';

export function isLibrarySaveEnabled(libraryId: string | null | undefined): libraryId is string {
    return (
        typeof libraryId === 'string' && libraryId.length > 0 && libraryId !== NO_LIBRARY_SAVE_ID
    );
}
