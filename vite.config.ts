import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { crx } from '@crxjs/vite-plugin';
import { resolve } from 'path';
import manifest from './manifest.json';

// Read the client ID from manifest at build time so it's baked into the bundle
// (CRXJS does not preserve the oauth2 field in the output manifest)
const GITHUB_CLIENT_ID = manifest.oauth2?.client_id ?? '';

export default defineConfig({
  plugins: [
    react(),
    crx({ manifest }),
  ],
  resolve: {
    alias: {
      '@': resolve(__dirname, 'src'),
      '@background': resolve(__dirname, 'src/background'),
      '@content': resolve(__dirname, 'src/content'),
      '@popup': resolve(__dirname, 'src/popup'),
      '@options': resolve(__dirname, 'src/options'),
      '@dashboard': resolve(__dirname, 'src/dashboard'),
      '@components': resolve(__dirname, 'src/components'),
      '@hooks': resolve(__dirname, 'src/hooks'),
      '@services': resolve(__dirname, 'src/services'),
      '@storage': resolve(__dirname, 'src/storage'),
      '@types': resolve(__dirname, 'src/types'),
      '@utils': resolve(__dirname, 'src/utils'),
      '@platforms': resolve(__dirname, 'src/platforms'),
      '@analytics': resolve(__dirname, 'src/analytics'),
    },
  },
  build: {
    rollupOptions: {
      input: {
        popup: resolve(__dirname, 'src/popup/index.html'),
        options: resolve(__dirname, 'src/options/index.html'),
        dashboard: resolve(__dirname, 'src/dashboard/index.html'),
      },
    },
    target: 'esnext',
    minify: false,
    sourcemap: true,
  },
  define: {
    'process.env.NODE_ENV': JSON.stringify(process.env.NODE_ENV || 'development'),
    '__GITHUB_CLIENT_ID__': JSON.stringify(GITHUB_CLIENT_ID),
  },
});
