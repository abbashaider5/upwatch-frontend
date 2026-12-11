import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwind from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';
export default defineConfig({
  root: fileURLToPath(new URL('.', import.meta.url)),
  plugins: [react(), tailwind(), VitePWA({
    strategies: 'injectManifest', srcDir: 'src', filename: 'firebase-messaging-sw.js', injectRegister: false,
    registerType: 'prompt', includeAssets: ['icons/*.png', 'offline.html'],
    manifest: { name: 'UpWatch Website Monitoring', short_name: 'UpWatch', start_url: '/dashboard',
      display: 'standalone', theme_color: '#142e4b', background_color: '#e9edf1',
      icons: [192, 512].map(size => ({ src: '/icons/icon-' + size + '.png', sizes: size + 'x' + size, type: 'image/png', purpose: 'any' }))
        .concat({ src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }),
    },
  })],
  server: { proxy: { '/api': 'http://127.0.0.1:3030' } },
});
