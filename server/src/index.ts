import { config } from './config';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import { Server } from 'socket.io';
import { requireAuth } from './auth';
import { errorHandler } from './errors';
import { prisma } from './prisma';
import { setIO } from './realtime';
import authRouter from './routes/auth';
import dmRouter from './routes/dm';
import generalRouter from './routes/general';
import postsRouter from './routes/posts';
import usersRouter from './routes/users';
import { DEMO_EMAIL, DEMO_PASSWORD, seedDatabase } from './seed';
import { setupSocket } from './socket';

async function main() {
  const app = express();
  app.disable('x-powered-by');
  // The Vite dev proxy (and typical reverse proxies) connect over loopback.
  app.set('trust proxy', 'loopback');
  app.use(cors({ origin: config.clientOrigins, credentials: true }));
  app.use(express.json({ limit: '100kb' }));
  app.use(cookieParser());

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });
  app.use('/api/auth', authRouter);
  app.use('/api/users', requireAuth, usersRouter);
  app.use('/api/dm', requireAuth, dmRouter);
  app.use('/api/general', requireAuth, generalRouter);
  app.use('/api/posts', requireAuth, postsRouter);
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Not found' });
  });

  // In production, serve the built client from the same origin.
  const clientDist = path.resolve(__dirname, '../../client/dist');
  if (fs.existsSync(path.join(clientDist, 'index.html'))) {
    app.use(express.static(clientDist));
    app.use((req, res, next) => {
      if (req.method !== 'GET' || req.path.startsWith('/socket.io')) return next();
      res.sendFile(path.join(clientDist, 'index.html'));
    });
  }

  app.use(errorHandler);

  const server = http.createServer(app);
  const io = new Server(server, { cors: { origin: config.clientOrigins, credentials: true } });
  setIO(io);
  setupSocket(io);

  try {
    if (config.autoSeed && (await prisma.user.count()) === 0) {
      await seedDatabase(prisma);
      console.log(`[seed] Empty database seeded with demo data (${DEMO_EMAIL} / ${DEMO_PASSWORD}).`);
    }
  } catch (err) {
    console.error('[startup] Could not access the database. Did you run `npm run db:migrate`?');
    throw err;
  }

  server.listen(config.port, () => {
    console.log(`[server] API and Socket.IO listening on http://localhost:${config.port}`);
  });

  const shutdown = () => {
    io.close();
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
