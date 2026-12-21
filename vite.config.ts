import { fileURLToPath, URL } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig(({mode,command}) => {
  const layout = mode === 'layout';
  const api = layout ? 'http://127.0.0.1:3002' : 'http://127.0.0.1:3001';
  return {
    plugins: [
      {
        name: 'curve-development-entry',
        transformIndexHtml: {
          order: 'pre',
          handler(html) {
            return layout || command === 'build' ? html : html.replace('src="/src/main.tsx"', 'src="/src/dev/main.tsx"');
          },
        },
      },
      react(),
      tailwindcss(),
    ],
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url)),
      },
    },
    server: {
      port: layout ? 5174 : 5173,
      strictPort: true,
      watch: {
        ignored: ['**/data/**', '**/output/**', '**/dist/**', '**/.git/**']
      },
      proxy: {
        '/api': api,
        '/tracker.js': api
      }
    }
  };
});
