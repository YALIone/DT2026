import 'dotenv/config';
import os from 'node:os';
import path from 'node:path';

const isProd = process.env.NODE_ENV === 'production';
/** Running as a Vercel serverless function (read-only filesystem, no long-lived connections). */
const isServerless = !!process.env.VERCEL;

/**
 * Database location:
 *  - DATABASE_URL=file:...           local SQLite file (default: server/prisma/dev.db)
 *  - DATABASE_URL=libsql://...       Turso / libSQL, persistent and shared by all serverless instances
 *  - unset on Vercel                 /tmp/confnet.db: writable but ephemeral and per instance (demo only)
 */
// One connection on /tmp: requests on an instance queue instead of fighting over SQLite's write lock.
const databaseUrl =
  process.env.DATABASE_URL ||
  (isServerless
    ? `file:${path.posix.join(os.tmpdir().replace(/\\/g, '/'), 'confnet.db')}?connection_limit=1`
    : 'file:./dev.db');
// Prisma reads DATABASE_URL from the environment, so it must be set before the client is created.
process.env.DATABASE_URL = databaseUrl;
const useLibsql =
  process.env.DATABASE_DRIVER === 'libsql' || /^(libsql|https?|wss?):\/\//i.test(databaseUrl);
/**
 * A local SQLite file on a serverless host: every instance has its own copy, wiped on cold start.
 * Anything that must agree across instances (token secret, user rows) can't live only in it.
 */
const ephemeralDatabase = isServerless && !useLibsql;

function parseTrustProxy(value: string | undefined): boolean | number | string {
  // Vercel's edge is one hop and overwrites X-Forwarded-For with the real client IP.
  if (!value) return isServerless ? 1 : 'loopback';
  if (value === 'true') return true;
  if (value === 'false') return false;
  return /^\d+$/.test(value) ? Number(value) : value;
}

const configuredSecret = process.env.JWT_SECRET ?? '';

export const config = {
  isProd,
  isServerless,
  port: Number(process.env.PORT) || 4000,
  databaseUrl,
  useLibsql,
  ephemeralDatabase,
  databaseAuthToken: process.env.DATABASE_AUTH_TOKEN || process.env.TURSO_AUTH_TOKEN || undefined,
  /**
   * Explicit secret from the environment. When absent: a random secret stored in the (shared) database,
   * or, on an ephemeral per-instance database, a fixed fallback so tokens verify on every instance.
   */
  jwtSecretFromEnv:
    configuredSecret.length >= 16 && configuredSecret !== 'change-me-to-a-long-random-string' ? configuredSecret : null,
  jwtExpiresInSeconds: 60 * 60 * 24 * 7,
  cookieName: 'conf_token',
  cookieSecure: process.env.COOKIE_SECURE ? process.env.COOKIE_SECURE === 'true' : isProd || isServerless,
  clientOrigins: (process.env.CLIENT_ORIGIN ?? 'http://localhost:5173')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),
  autoSeed: process.env.AUTO_SEED !== 'false',
  // Which proxies to trust for client IPs (rate limiting). Vercel/Render/Railway sit behind one.
  trustProxy: parseTrustProxy(process.env.TRUST_PROXY),
  /** Socket.IO for a long-running server; HTTP polling where WebSockets can't be held open. */
  realtimeMode: (process.env.REALTIME_MODE === 'polling' || process.env.REALTIME_MODE === 'socket'
    ? process.env.REALTIME_MODE
    : isServerless
      ? 'polling'
      : 'socket') as 'polling' | 'socket',
};
