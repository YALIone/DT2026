import { config } from './config';
import { PrismaLibSQL } from '@prisma/adapter-libsql';
import { PrismaClient } from '@prisma/client';

function createClient(): PrismaClient {
  if (config.useLibsql) {
    // Turso / libSQL over HTTP or WebSocket via the Prisma driver adapter.
    const adapter = new PrismaLibSQL({ url: config.databaseUrl, authToken: config.databaseAuthToken });
    return new PrismaClient({ adapter });
  }
  return new PrismaClient();
}

// Reuse one client per process (serverless instances keep module state between warm invocations).
const globalForPrisma = globalThis as unknown as { __confnetPrisma?: PrismaClient };
export const prisma = globalForPrisma.__confnetPrisma ?? createClient();
globalForPrisma.__confnetPrisma = prisma;
