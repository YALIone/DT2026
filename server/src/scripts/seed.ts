// Seeds demo data. Without flags it only seeds an empty database; with --reset it wipes everything first.
import { ensureSchema } from '../db/schema';
import { prisma } from '../prisma';
import { clearDatabase, DEMO_EMAIL, DEMO_PASSWORD, seedDatabase } from '../seed';

async function main() {
  await ensureSchema(prisma);
  const reset = process.argv.includes('--reset');
  if (reset) {
    await clearDatabase(prisma);
    console.log('[seed] Cleared existing data.');
  } else if ((await prisma.user.count()) > 0) {
    console.log('[seed] Database already has data; skipping. Use `npm run db:reset` to start over.');
    return;
  }
  await seedDatabase(prisma);
  console.log(`[seed] Demo data created. Sign in with ${DEMO_EMAIL} / ${DEMO_PASSWORD}`);
}

main()
  .catch((err) => {
    console.error('[seed] Failed:', err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
