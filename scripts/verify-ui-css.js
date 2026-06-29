#!/usr/bin/env node
/**
 * Verifies dist/ui.css exists after UI bundle (esbuild extracts Ant Design CSS).
 */
const fs = require('fs');
const path = require('path');

const cssPath = path.resolve(__dirname, '../dist/ui.css');

if (!fs.existsSync(cssPath)) {
    console.error('dist/ui.css not found. Run build:ui:js first.');
    process.exit(1);
}

const stat = fs.statSync(cssPath);
if (stat.size < 100) {
    console.error(`dist/ui.css is too small (${stat.size} bytes). CSS extraction may have failed.`);
    process.exit(1);
}

console.log(`dist/ui.css OK (${stat.size} bytes)`);
