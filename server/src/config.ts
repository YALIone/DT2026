import 'dotenv/config';
import crypto from 'node:crypto';

const isProd = process.env.NODE_ENV === 'production';

// Default database location so the app works even without a .env file.
if (!process.env.DATABASE_URL) {
  process.env.DATABASE_URL = 'file:./dev.db';
}

let jwtSecret = process.env.JWT_SECRET ?? '';
if (jwtSecret.length < 16 || jwtSecret === 'change-me-to-a-long-random-string') {
  if (isProd) {
    throw new Error('JWT_SECRET must be set to a random string of at least 16 characters in production.');
  }
  jwtSecret = crypto.randomBytes(32).toString('hex');
  console.warn(
    '[config] JWT_SECRET is not configured; using a random secret for this process (sessions reset on restart). Run `npm run setup` to create server/.env.',
  );
}

function parseTrustProxy(value: string | undefined): boolean | number | string {
  if (!value) return 'loopback';
  if (value === 'true') return true;
  if (value === 'false') return false;
  return /^\d+$/.test(value) ? Number(value) : value;
}

export const config = {
  isProd,
  port: Number(process.env.PORT) || 4000,
  jwtSecret,
  jwtExpiresInSeconds: 60 * 60 * 24 * 7,
  cookieName: 'conf_token',
  cookieSecure: process.env.COOKIE_SECURE ? process.env.COOKIE_SECURE === 'true' : isProd,
  clientOrigins: (process.env.CLIENT_ORIGIN ?? 'http://localhost:5173')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),
  autoSeed: process.env.AUTO_SEED !== 'false',
  // Which proxies to trust for client IPs (rate limiting). Use 1 behind a single hosting proxy (Render, Railway).
  trustProxy: parseTrustProxy(process.env.TRUST_PROXY),
};
