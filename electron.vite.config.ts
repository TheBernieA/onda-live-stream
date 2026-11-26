import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig } from 'electron-vite';
import type { Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { PROD_CSP } from './src/electron/security/csp';

const root = import.meta.dirname;
const pkg = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8')) as { version: string };

/** The packaged page carries the strict CSP as a meta tag; in dev, main sends a relaxed header. */
function prodCsp(): Plugin {
  return {
    name: 'onda-prod-csp',
    apply: 'build',
    transformIndexHtml: (html) =>
      html.replace(
        '<head>',
        `<head>\n    <meta http-equiv="Content-Security-Policy" content="${PROD_CSP}" />`,
      ),
  };
}

export default defineConfig({
  main: {
    build: {
      rolldownOptions: { input: { index: resolve(root, 'src/electron/main.ts') } },
    },
  },
  preload: {
    build: {
      // Sandboxed preloads must be self-contained CommonJS bundles.
      externalizeDeps: false,
      isolatedEntries: true,
      rolldownOptions: {
        input: {
          studio: resolve(root, 'src/electron/preload/studio.ts'),
          program: resolve(root, 'src/electron/preload/program.ts'),
        },
        output: { format: 'cjs', entryFileNames: '[name].cjs' },
      },
    },
  },
  renderer: {
    root: resolve(root, 'src/renderer'),
    plugins: [react(), tailwindcss(), prodCsp()],
    define: { __APP_VERSION__: JSON.stringify(pkg.version) },
    build: {
      // electron-vite leaves pages unminified; a minified page parses and starts faster.
      minify: true,
      // Fonts and images stay files: the CSP allows them from 'self', not data: URIs.
      assetsInlineLimit: 0,
      rolldownOptions: {
        input: {
          studio: resolve(root, 'src/renderer/studio/index.html'),
          program: resolve(root, 'src/renderer/program/index.html'),
        },
      },
    },
  },
});
