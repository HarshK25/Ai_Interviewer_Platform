import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';

export default defineConfig(({ command }) => ({
  plugins: [react()],
  // Serve compiled assets from /static/ when built for FastAPI's StaticFiles mount
  base: command === 'build' ? '/static/' : '/',
  resolve: {
    alias: { '@': path.resolve(__dirname, 'src') },
  },
  server: {
    port: 5173,
    proxy: {
      '/auth': 'http://localhost:8001',
      '/resume': 'http://localhost:8001',
      '/interview': 'http://localhost:8001',
      '/voice': 'http://localhost:8001',
      '/scoring': 'http://localhost:8001',
      '/scorecard': 'http://localhost:8001',
      '/dashboard': 'http://localhost:8001',
      '/health': 'http://localhost:8001',
    },
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    sourcemap: false,
  },
}));
