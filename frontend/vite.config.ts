import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const inDocker = !!process.env.API_PROXY_TARGET;

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    strictPort: true,
    proxy: { '/api': process.env.API_PROXY_TARGET ?? 'http://localhost:5080' },
    watch: { usePolling: inDocker },
  },
  // Pre-bundle three.js at start-up, so opening the 3D view the first time doesn't reload the page.
  optimizeDeps: {
    include: ['three', 'three/addons/controls/OrbitControls.js', 'three/addons/renderers/CSS2DRenderer.js'],
  },
  build: {
    // three.js is one lazily loaded chunk (~150 kB gzipped), fetched only when the 3D view opens.
    chunkSizeWarningLimit: 700,
  },
});
