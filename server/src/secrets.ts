import crypto from 'node:crypto';
import { config } from './config';
import { prisma } from './prisma';

/**
 * Used only when JWT_SECRET is unset AND the database is a per-instance /tmp file on Vercel. Tokens
 * must verify on every instance, and those instances share nothing but the code, so the secret has to
 * come from the code. It is public, so tokens are forgeable: acceptable only for that throwaway demo
 * mode, whose data is wiped on every cold start anyway. Set JWT_SECRET for anything real.
 */
const EPHEMERAL_DEMO_SECRET = 'confnet-vercel-static-secret-2026';

const SECRET_KEY = 'jwt_secret';
const INSTANCE_KEY = 'db_instance_id';

let jwtSecret: string | null = config.jwtSecretFromEnv;
let databaseId: string | null = null;

/** Reads a setting, creating it with `initial` if missing; safe when instances race. */
async function getOrCreateSetting(key: string, initial: string): Promise<string> {
  await prisma.$executeRawUnsafe(`INSERT OR IGNORE INTO "AppSetting" ("key", "value") VALUES (?, ?)`, key, initial);
  return (await prisma.appSetting.findUniqueOrThrow({ where: { key } })).value;
}

/**
 * Resolves the token-signing secret and the database's identity. Without JWT_SECRET:
 *  - shared database (local file, Turso): a random secret generated once and stored in it;
 *  - ephemeral /tmp database on Vercel: the fixed demo secret above.
 */
export async function initSecrets(): Promise<void> {
  databaseId = await getOrCreateSetting(INSTANCE_KEY, crypto.randomBytes(6).toString('hex'));
  if (jwtSecret) return;
  if (config.ephemeralDatabase) {
    jwtSecret = EPHEMERAL_DEMO_SECRET;
    console.warn('[auth] JWT_SECRET is not set; using the built-in demo secret. Set JWT_SECRET in production.');
    return;
  }
  jwtSecret = await getOrCreateSetting(SECRET_KEY, crypto.randomBytes(48).toString('hex'));
  console.warn('[auth] JWT_SECRET is not set; using a generated secret stored in the database.');
}

export function getJwtSecret(): string {
  if (!jwtSecret) throw new Error('JWT secret not initialised; call initSecrets() during startup.');
  return jwtSecret;
}

/**
 * Random id stored in the database. Instances sharing a database report the same id; on Vercel's
 * per-instance /tmp databases it differs, which tells the polling endpoint that a client's cursor
 * belongs to another database.
 */
export function getDatabaseId(): string {
  if (!databaseId) throw new Error('Database id not initialised; call initSecrets() during startup.');
  return databaseId;
}
