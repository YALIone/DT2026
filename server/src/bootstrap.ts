import { Prisma } from '@prisma/client';
import { config } from './config';
import { ensureSchema } from './db/schema';
import { prisma } from './prisma';
import { initJwtSecret } from './secrets';
import { DEMO_EMAIL, DEMO_PASSWORD, seedDatabase } from './seed';

let ready: Promise<void> | null = null;

async function prepare(): Promise<void> {
  const applied = await ensureSchema(prisma);
  if (applied > 0) console.log(`[db] Applied ${applied} migration(s).`);
  await initJwtSecret();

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
 * Creates/updates the schema, resolves the JWT secret and seeds an empty database. Runs once per
 * process; a failure is retried on the next call instead of being cached.
 */
export function ensureReady(): Promise<void> {
  if (!ready) {
    ready = prepare().catch((err) => {
      ready = null;
      throw err;
    });
  }
  return ready;
}
