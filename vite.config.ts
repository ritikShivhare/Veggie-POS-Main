import {offlineShellPlugin} from './service-worker-plugin';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig} from 'vite';

export default defineConfig(({mode}) => {
  const pages = mode === 'pages';
  return {
    plugins: [react(), tailwindcss(), pages ? {
      name: 'pages-marketing-entry',
      transformIndexHtml: { order: 'pre', handler: (html: string) => html.replace('/src/main.tsx', '/src/main-marketing.tsx').replace('<link rel="manifest" href="/manifest.webmanifest" />', '') },
    } : offlineShellPlugin()],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    build:{outDir:pages ? 'dist/pages' : 'dist/client',rollupOptions:pages ? {} : {output:{manualChunks:{react:['react','react-dom'],icons:['lucide-react'],offline:['dexie'],motion:['motion']}}}},
    server: {
      host: '0.0.0.0',
      port: 3000,
      allowedHosts: true as const,
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
