#!/usr/bin/env node
/**
 * Dev watch: separate bundles for code.js / ui.js+ui.css, then inline ui.html.
 */
const esbuild = require('esbuild');
const { spawn } = require('child_process');
const path = require('path');

const root = path.resolve(__dirname, '..');
let inlineTimer = null;

function runInlineUi() {
    if (inlineTimer) clearTimeout(inlineTimer);
    inlineTimer = setTimeout(() => {
        const child = spawn('bun', ['run', path.join(__dirname, 'inline-ui.js')], {
            cwd: root,
            stdio: 'inherit',
            shell: true,
        });
        child.on('error', (err) => console.error('[watch] inline-ui failed:', err));
    }, 150);
}

const shared = {
    platform: 'browser',
    format: 'iife',
    target: 'es2017',
    logLevel: 'info',
};

async function main() {
    const codeCtx = await esbuild.context({
        ...shared,
        entryPoints: [path.join(root, 'src/code.ts')],
        outfile: path.join(root, 'dist/code.js'),
        bundle: true,
        loader: { '.ts': 'ts' },
        globalName: 'figmaPluginCode',
    });

    const uiCtx = await esbuild.context({
        ...shared,
        entryPoints: [path.join(root, 'src/ui.tsx')],
        outdir: path.join(root, 'dist'),
        bundle: true,
        loader: { '.tsx': 'tsx' },
        jsx: 'automatic',
        plugins: [
            {
                name: 'inline-ui-on-ui-build',
                setup(build) {
                    build.onEnd((result) => {
                        if (!result.errors.length) runInlineUi();
                    });
                },
            },
        ],
    });

    await codeCtx.watch();
    await uiCtx.watch();
    runInlineUi();

    console.log('[watch] Watching src/code.ts and src/ui.tsx…');
}

main().catch((err) => {
    console.error('[watch] Failed to start:', err);
    process.exit(1);
});
