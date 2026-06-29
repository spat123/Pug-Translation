export const MYMEMORY_EMAIL_STORAGE = 'myMemoryContactEmail';

export async function getMyMemoryEmail(): Promise<string> {
    try {
        const email = await figma.clientStorage.getAsync(MYMEMORY_EMAIL_STORAGE);
        return typeof email === 'string' ? email.trim() : '';
    } catch (e) {
        console.error('[MyMemory] Error reading email:', e);
        return '';
    }
}

export async function saveMyMemoryEmail(email: string): Promise<void> {
    await figma.clientStorage.setAsync(MYMEMORY_EMAIL_STORAGE, email.trim());
}
