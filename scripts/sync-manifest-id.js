#!/usr/bin/env node
/**
 * Applies Figma plugin ID from plugin-id.local or FIGMA_PLUGIN_ID env to manifest.json.
 * Each developer creates plugin-id.local once (see plugin-id.local.example).
 */
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const manifestPath = path.join(root, 'manifest.json');
const localIdPath = path.join(root, 'plugin-id.local');

const fromEnv = process.env.FIGMA_PLUGIN_ID?.trim();
const fromFile = fs.existsSync(localIdPath) ? fs.readFileSync(localIdPath, 'utf8').trim() : '';
const pluginId = fromEnv || fromFile;

if (!pluginId) {
    console.log('[manifest-id] No plugin-id.local or FIGMA_PLUGIN_ID — keeping manifest id as-is.');
    process.exit(0);
}

const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
if (manifest.id === pluginId) {
    process.exit(0);
}

manifest.id = pluginId;
fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n', 'utf8');
console.log(`[manifest-id] Updated manifest.json id → ${pluginId}`);
