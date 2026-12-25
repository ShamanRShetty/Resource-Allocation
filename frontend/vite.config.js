import { defineConfig } from 'vite';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [
    react(),
    {
      name: 'offline-route-cache',
      apply: 'build',
      generateBundle(_, bundle) {
        // Lazy routes, styles and fonts must work even before their first visit.
        const assets = Object.keys(bundle)
          .filter((file) => file.startsWith('assets/') && !file.endsWith('.map'))
          .sort()
          .map((file) => '/' + file);
        const template = readFileSync(new URL('./src/offline/sw.template', import.meta.url), 'utf8');
        const version = createHash('sha256')
          .update(template + JSON.stringify(assets) + bundle['index.html'].source)
          .digest('hex')
          .slice(0, 16);
        this.emitFile({
          type: 'asset',
          fileName: 'sw.js',
          source: template.replace('__BUILD__', version).replace('__BUNDLES__', JSON.stringify(assets))
        });
      },
      enforce: 'post'
    }
  ],

  resolve: {
    alias: { '@': '/src' }
  },

  server: {
    host: true,
    port: 5173,
    open: false,
    cors: true,
    proxy: {
      '/api': {
        target: 'http://localhost:5000',
        changeOrigin: true,
        secure: false
      }
    }
  },

  optimizeDeps: {
    force: true,
    exclude: ['leaflet', 'react-leaflet'],
    include: ['react', 'react-dom', 'react-router-dom']
  },

  build: {
    outDir: 'dist',
    sourcemap: true,
    rollupOptions: {
      output: {
        manualChunks: {
          vendor: ['react', 'react-dom', 'react-router-dom'],
          charts: ['recharts'],
          maps: ['maplibre-gl']
        }
      }
    }
  }
});
