// Creates server/.env from server/.env.example with a freshly generated JWT secret.
// Safe to re-run: an existing .env is never overwritten.
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const example = resolve(root, 'server/.env.example');
const target = resolve(root, 'server/.env');

if (existsSync(target)) {
  console.log('[setup] server/.env already exists, leaving it untouched.');
} else {
  const secret = randomBytes(48).toString('hex');
  const content = readFileSync(example, 'utf8').replace(/^JWT_SECRET=.*$/m, `JWT_SECRET=${secret}`);
  writeFileSync(target, content);
  console.log('[setup] Created server/.env with a random JWT_SECRET.');
}
