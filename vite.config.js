import { defineConfig } from 'vite';

export default defineConfig(({ command }) => ({
  // GitHub Pages project site: https://truziqscripting.github.io/thp-finance/
  base: command === 'build' ? '/thp-finance/' : '/',
  appType: 'spa',
  server: { host: '127.0.0.1', port: 4173, strictPort: true },
  preview: { host: '127.0.0.1', port: 4173, strictPort: true }
}));
