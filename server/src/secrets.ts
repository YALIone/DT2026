import crypto from 'node:crypto';
import { config } from './config';
import { prisma } from './prisma';

const SETTING_KEY = 'jwt_secret';
let jwtSecret: string | null = config.jwtSecretFromEnv;

/**
 * Resolves the token-signing secret: JWT_SECRET if configured, otherwise a random secret generated
 * once and stored in the database. Every instance sharing that database then signs and verifies with
 * the same secret, and a missing env var never crashes the app or makes the secret guessable.
 */
export async function initJwtSecret(): Promise<void> {
  if (jwtSecret) return;
  await prisma.$executeRawUnsafe(
    `INSERT OR IGNORE INTO "AppSetting" ("key", "value") VALUES (?, ?)`,
    SETTING_KEY,
    crypto.randomBytes(48).toString('hex'),
  );
  const row = await prisma.appSetting.findUniqueOrThrow({ where: { key: SETTING_KEY } });
  jwtSecret = row.value;
  console.warn('[auth] JWT_SECRET is not set; using a generated secret stored in the database.');
}

export function getJwtSecret(): string {
  if (!jwtSecret) throw new Error('JWT secret not initialised; call initJwtSecret() during startup.');
  return jwtSecret;
}
