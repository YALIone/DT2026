import { config } from './config';
import fs from 'node:fs';
import path from 'node:path';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { type Express } from 'express';
import { requireAuth } from './auth';
import { dbReadyMiddleware } from './bootstrap';
import { errorHandler } from './errors';
import authRouter from './routes/auth';
import dmRouter from './routes/dm';
import generalRouter from './routes/general';
import postsRouter from './routes/posts';
import realtimeRouter from './routes/realtime';
import usersRouter from './routes/users';

/** Builds the Express app without listening, so it can run as a server or as a serverless function. */
export function createApp({ serveClient = false }: { serveClient?: boolean } = {}): Express {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', config.trustProxy);
  app.use(cors({ origin: config.clientOrigins, credentials: true }));
  app.use(express.json({ limit: '100kb' }));
  app.use(cookieParser());

  // Every API request waits for schema + seed + secrets; on a cold serverless instance the first
  // parallel requests all wait for the same initialisation.
  app.use('/api', dbReadyMiddleware);
  app.get('/api/health', (_req, res) => {
    // The client reads `realtime` to choose between Socket.IO and HTTP polling.
    res.json({ ok: true, realtime: config.realtimeMode });
  });
  app.use('/api/auth', authRouter);
  app.use('/api/users', requireAuth, usersRouter);
  app.use('/api/dm', requireAuth, dmRouter);
  app.use('/api/general', requireAuth, generalRouter);
  app.use('/api/posts', requireAuth, postsRouter);
  app.use('/api/realtime', requireAuth, realtimeRouter);
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Not found' });
  });

  // A standalone production server can also serve the built client from the same origin.
  if (serveClient) {
    const clientDist = path.resolve(__dirname, '../../client/dist');
    if (fs.existsSync(path.join(clientDist, 'index.html'))) {
      app.use(express.static(clientDist));
      app.use((req, res, next) => {
        if (req.method !== 'GET' || req.path.startsWith('/socket.io')) return next();
        res.sendFile(path.join(clientDist, 'index.html'));
      });
    }
  }

  app.use(errorHandler);
  return app;
}
