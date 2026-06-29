export const AZURE_KEY_STORAGE = 'azureTranslatorKey';
export const AZURE_REGION_STORAGE = 'azureTranslatorRegion';

export interface AzureCredentials {
    key: string;
    region: string;
}
