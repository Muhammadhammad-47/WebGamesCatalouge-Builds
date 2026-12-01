import { defineConfig } from 'vite';
import { cpSync, existsSync } from 'node:fs';

// The optional models in /assets are loaded at runtime (not imported), so copy the folder into the build.
const copyAssets = {
  name: 'copy-assets',
  closeBundle() { if (existsSync('assets')) cpSync('assets', 'dist/assets', { recursive: true }); },
};

// base './' so the built game works from any sub-folder (for example GitHub Pages)
export default defineConfig({
  base: './',
  server: { open: true },
  build: { target: 'es2020', chunkSizeWarningLimit: 900 },
  plugins: [copyAssets],
});
