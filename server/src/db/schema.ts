import type { PrismaClient } from '@prisma/client';
import { MIGRATIONS } from './migrations.generated';

const LEDGER = '_confnet_migrations';

function statements(sql: string): string[] {
  return sql
    .split('\n')
    .filter((line) => !line.trim().startsWith('--'))
    .join('\n')
    .split(/;\s*(?:\n|$)/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/** Makes CREATE statements safe to re-run when two cold starts race. */
function idempotent(statement: string): string {
  return statement
    .replace(/^CREATE TABLE "/i, 'CREATE TABLE IF NOT EXISTS "')
    .replace(/^CREATE UNIQUE INDEX "/i, 'CREATE UNIQUE INDEX IF NOT EXISTS "')
    .replace(/^CREATE INDEX "/i, 'CREATE INDEX IF NOT EXISTS "');
}

async function tableExists(prisma: PrismaClient, name: string): Promise<boolean> {
  const rows = await prisma.$queryRawUnsafe<Array<{ name: string }>>(
    `SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?`,
    name,
  );
  return rows.length > 0;
}

/**
 * Applies the embedded Prisma migrations that this database hasn't seen yet. Used where the Prisma
 * CLI can't run (serverless functions, Turso). Migrations already applied by `prisma migrate deploy`
 * are recognised from Prisma's own ledger, so this is safe on every database.
 */
export async function ensureSchema(prisma: PrismaClient): Promise<number> {
  await prisma.$executeRawUnsafe(
    `CREATE TABLE IF NOT EXISTS "${LEDGER}" ("name" TEXT NOT NULL PRIMARY KEY, "appliedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP)`,
  );
  const applied = new Set(
    (await prisma.$queryRawUnsafe<Array<{ name: string }>>(`SELECT name FROM "${LEDGER}"`)).map((r) => r.name),
  );
  if (await tableExists(prisma, '_prisma_migrations')) {
    const rows = await prisma.$queryRawUnsafe<Array<{ migration_name: string }>>(
      `SELECT migration_name FROM "_prisma_migrations" WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL`,
    );
    rows.forEach((r) => applied.add(r.migration_name));
  }

  let count = 0;
  for (const migration of MIGRATIONS) {
    if (applied.has(migration.name)) continue;
    for (const statement of statements(migration.sql)) {
      try {
        await prisma.$executeRawUnsafe(idempotent(statement));
      } catch (err) {
        // Another instance may have applied the same ALTER concurrently.
        if (!/duplicate column|already exists/i.test(String((err as Error)?.message ?? err))) throw err;
      }
    }
    await prisma.$executeRawUnsafe(`INSERT OR IGNORE INTO "${LEDGER}" ("name") VALUES (?)`, migration.name);
    count += 1;
  }
  return count;
}
