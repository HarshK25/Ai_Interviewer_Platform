import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';

export default defineConfig(({ command }) => ({
  plugins: [react()],
  // Use VITE_BASE_PATH=/ for Cloudflare Pages; default /static/ for FastAPI serving
  base: process.env.VITE_BASE_PATH || (command === 'build' ? '/static/' : '/'),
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
