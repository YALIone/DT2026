import { Prisma } from '@prisma/client';
import type { RequestHandler } from 'express';
import { config } from './config';
import { ensureSchema } from './db/schema';
import { prisma } from './prisma';
import { initSecrets } from './secrets';
import { DEMO_EMAIL, DEMO_PASSWORD, seedDatabase } from './seed';

let initPromise: Promise<void> | null = null;

async function prepare(): Promise<void> {
  if (!config.useLibsql) {
    // Wait up to 5 s for a lock instead of failing with SQLITE_BUSY. PRAGMA returns a row, hence $queryRaw.
    await prisma.$queryRawUnsafe('PRAGMA busy_timeout = 5000');
  }
  const applied = await ensureSchema(prisma);
  if (applied > 0) console.log(`[db] Applied ${applied} migration(s).`);
  await initSecrets();

  if (config.autoSeed && (await prisma.user.count()) === 0) {
    try {
      await seedDatabase(prisma);
      console.log(`[seed] Empty database seeded with demo data (${DEMO_EMAIL} / ${DEMO_PASSWORD}).`);
    } catch (err) {
      // A concurrent cold start seeded first (fixed seed ids collide); that's fine.
      if (!(err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002')) throw err;
    }
  }
}

/**
 * Creates the schema, resolves the secrets and seeds an empty database. All concurrent callers share
 * one promise, so parallel requests on a cold instance wait for the same initialisation instead of
 * racing it. A failure is not cached: the next request retries.
 */
export function ensureDbReady(): Promise<void> {
  if (!initPromise) {
    initPromise = prepare().catch((err) => {
      initPromise = null;
      throw err;
    });
  }
  return initPromise;
}

/** Holds every /api request until the database is ready; answers 503 (retryable) if it can't be. */
export const dbReadyMiddleware: RequestHandler = (_req, res, next) => {
  ensureDbReady().then(
    () => next(),
    (err: unknown) => {
      console.error('[db] Initialisation failed', err);
      res.status(503).json({ error: 'The server is starting up or the database is unreachable. Please retry.' });
    },
  );
};
