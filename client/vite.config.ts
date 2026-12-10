import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const API_TARGET = process.env.API_URL ?? 'http://localhost:4000';

// Vercel sets VERCEL=1 during builds. Serverless functions can't hold WebSockets, so Vercel builds
// poll over HTTP and never load Socket.IO. Override with VITE_REALTIME_MODE=auto|socket|polling.
const requested = process.env.VITE_REALTIME_MODE;
const REALTIME_MODE =
  requested === 'auto' || requested === 'socket' || requested === 'polling'
    ? requested
    : process.env.VERCEL
      ? 'polling'
      : 'auto';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  define: {
    __CONFNET_REALTIME_MODE__: JSON.stringify(REALTIME_MODE),
  },
  server: {
    port: 5173,
    proxy: {
      '/api': { target: API_TARGET, changeOrigin: true },
      '/socket.io': { target: API_TARGET, changeOrigin: true, ws: true },
    },
  },
});
