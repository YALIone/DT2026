// Long-running server: local development (`npm run dev`) and `npm start`.
import { config } from './config';
import http from 'node:http';
import { Server } from 'socket.io';
import { createApp } from './app';
import { ensureDbReady } from './bootstrap';
import { prisma } from './prisma';
import { setIO } from './realtime';
import { setupSocket } from './socket';

async function main() {
  try {
    await ensureDbReady();
  } catch (err) {
    console.error('[startup] Could not prepare the database. Check DATABASE_URL.');
    throw err;
  }

  const app = createApp({ serveClient: true });
  const server = http.createServer(app);
  if (config.realtimeMode === 'socket') {
    const io = new Server(server, { cors: { origin: config.clientOrigins, credentials: true } });
    setIO(io);
    setupSocket(io);
  }

  server.listen(config.port, () => {
    console.log(`[server] API listening on http://localhost:${config.port} (realtime: ${config.realtimeMode})`);
  });

  const shutdown = () => {
    server.close(() => {
      void prisma.$disconnect().then(() => process.exit(0));
    });
    setTimeout(() => process.exit(0), 3000).unref();
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
