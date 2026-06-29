#!/usr/bin/env node
/**
 * Syncs manifest.json from local dev files:
 * - plugin-id.local / FIGMA_PLUGIN_ID → manifest.id
 * - libre-domains.local → networkAccess.allowedDomains (LibreTranslate hosts)
 */
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const manifestPath = path.join(root, 'manifest.json');
const localIdPath = path.join(root, 'plugin-id.local');
const libreDomainsPath = path.join(root, 'libre-domains.local');

const BASE_LIBRE_DOMAINS = [
    'https://libretranslate.de',
    'https://libretranslate.com',
    'https://translate.argosopentech.com',
];

function readLines(filePath) {
    if (!fs.existsSync(filePath)) return [];
    return fs
        .readFileSync(filePath, 'utf8')
        .split('\n')
        .map((line) => line.trim())
        .filter((line) => line && !line.startsWith('#'));
}

function normalizeDomain(line) {
    if (line.startsWith('https://') || line.startsWith('http://')) {
        try {
            return new URL(line).origin;
        } catch {
            return null;
        }
    }
    return `https://${line.replace(/^\/\//, '')}`;
}

const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
let changed = false;

const fromEnv = process.env.FIGMA_PLUGIN_ID?.trim();
const fromFile = readLines(localIdPath)[0] || '';
const pluginId = fromEnv || fromFile;
if (pluginId && manifest.id !== pluginId) {
    manifest.id = pluginId;
    changed = true;
    console.log(`[sync-manifest] plugin id → ${pluginId}`);
}

const extraLibre = readLines(libreDomainsPath)
    .map(normalizeDomain)
    .filter(Boolean);

const requiredDomains = [
    'https://translate.googleapis.com',
    'https://api.mymemory.translated.net',
    'https://api.cognitive.microsofttranslator.com',
    'https://api.exchangerate.host',
    ...BASE_LIBRE_DOMAINS,
    ...extraLibre,
];

const uniqueDomains = [...new Set(requiredDomains)];
if (!manifest.networkAccess) {
    manifest.networkAccess = { allowedDomains: uniqueDomains, reasoning: '' };
}
const current = manifest.networkAccess.allowedDomains || [];
if (JSON.stringify(current) !== JSON.stringify(uniqueDomains)) {
    manifest.networkAccess.allowedDomains = uniqueDomains;
    changed = true;
    console.log(`[sync-manifest] allowedDomains updated (${uniqueDomains.length} entries)`);
}

if (changed) {
    fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n', 'utf8');
} else {
    console.log('[sync-manifest] manifest.json is up to date.');
}
