/**
 * prisma/seed-platform-settings-only.ts
 * Non-destructive: backfills PlatformSettings legal docs (privacy/terms)
 * and social links only. Safe to run in production at any time —
 * it never deletes data; it only creates the singleton row if missing
 * or fills null columns (see prisma/seed/platform-settings.seed.ts).
 *
 * Usage:
 *   pnpm db:seed:platform-settings   # legal + social
 *   pnpm db:seed:legal               # alias — same file
 *   pnpm db:seed:social              # alias — same file
 *   npx tsx prisma/seed-platform-settings-only.ts
 */
import { prisma } from './seed/client.js';
import { seedPlatformSettings } from './seed/platform-settings.seed.js';

async function main() {
  console.log(
    '\nSeeding PlatformSettings (legal + social links) only — non-destructive...\n',
  );
  const settings = await seedPlatformSettings(prisma);
  console.log('\n✅ PlatformSettings seed completed!');
  console.log('- id:', settings.id);
  console.log(
    '- platformName:',
    (settings as unknown as { platformName: string }).platformName,
  );
  console.log(
    '- privacyPolicy:',
    settings.privacyPolicy ? `${settings.privacyPolicy.length} chars` : 'null',
  );
  console.log(
    '- termsOfService:',
    settings.termsOfService
      ? `${settings.termsOfService.length} chars`
      : 'null',
  );
  console.log(
    '- socialLinkedinUrl:',
    (settings as unknown as { socialLinkedinUrl: string | null })
      .socialLinkedinUrl ?? 'null',
  );
  console.log(
    '- socialTwitterUrl:',
    (settings as unknown as { socialTwitterUrl: string | null })
      .socialTwitterUrl ?? 'null',
  );
  console.log(
    '- socialFacebookUrl:',
    (settings as unknown as { socialFacebookUrl: string | null })
      .socialFacebookUrl ?? 'null',
  );
  console.log(
    '- socialInstagramUrl:',
    (settings as unknown as { socialInstagramUrl: string | null })
      .socialInstagramUrl ?? 'null',
  );
  console.log('\nRun pnpm db:migrate:prod first if you added new columns.\n');
}

main()
  .catch((e) => {
    console.error('\n❌ PlatformSettings seed failed:', e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
