import { AZURE_KEY_STORAGE, AZURE_REGION_STORAGE, type AzureCredentials } from './azure-storage';

export async function getAzureCredentials(): Promise<AzureCredentials> {
    try {
        const [key, region] = await Promise.all([
            figma.clientStorage.getAsync(AZURE_KEY_STORAGE),
            figma.clientStorage.getAsync(AZURE_REGION_STORAGE),
        ]);
        return {
            key: typeof key === 'string' ? key : '',
            region: typeof region === 'string' ? region : '',
        };
    } catch (e) {
        console.error('[Azure] Error reading credentials:', e);
        return { key: '', region: '' };
    }
}

export async function saveAzureCredentials(key: string, region: string): Promise<void> {
    await Promise.all([
        figma.clientStorage.setAsync(AZURE_KEY_STORAGE, key.trim()),
        figma.clientStorage.setAsync(AZURE_REGION_STORAGE, region.trim()),
    ]);
}

export function maskAzureKey(key: string): string {
    if (!key) return '';
    if (key.length <= 4) return '****';
    return `${'*'.repeat(Math.min(key.length - 4, 8))}${key.slice(-4)}`;
}
