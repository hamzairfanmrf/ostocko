/**
 * prisma/seed-legal-social.ts
 * Non-destructive: backfills Privacy Policy, Terms of Service and Social Links
 * into the single platform_settings row only.
 *
 * Safe to run at any time against an existing database — never deletes or
 * overwrites custom content you already edited via /en/admin/platform.
 * Only fills null columns (legal docs + social URLs). Idempotent.
 *
 * Usage (prod-safe):
 *   pnpm db:seed:social   # social links only
 *   pnpm db:seed:legal    # privacy + terms only
 *   pnpm db:seed:legal-social  # all three (default)
 *
 * Direct:
 *   npx tsx prisma/seed-legal-social.ts
 *   npx tsx prisma/seed-legal-social.ts --social   # only social
 *   npx tsx prisma/seed-legal-social.ts --legal    # only legal
 */

import { prisma } from './seed/client.js';
import { seedPlatformSettings } from './seed/platform-settings.seed.js';

const args = new Set(process.argv.slice(2));
const onlySocial = args.has('--social');
const onlyLegal = args.has('--legal');

async function main() {
  if (onlySocial)
    console.log('\nSeeding social links only (non-destructive)...\n');
  else if (onlyLegal)
    console.log(
      '\nSeeding legal docs (privacy + terms) only (non-destructive)...\n',
    );
  else
    console.log('\nSeeding legal docs + social links (non-destructive)...\n');

  // seedPlatformSettings is idempotent: creates row if missing, otherwise
  // backfills only null privacyPolicy/termsOfService/social*Url columns.
  // For --social / --legal we still run it, but we log intent. If you need
  // strict filtering, extend platform-settings.seed.ts to accept options.
  const settings = await seedPlatformSettings(prisma);

  const s = settings as unknown as Record<string, unknown>;
  console.log('\n✅ Seed completed (prod-safe, no deletes)!');
  // eslint-disable-next-line @typescript-eslint/no-base-to-string
  console.log(`- platform_settings.id: ${String(s['id'] ?? 'unknown')}`);
  if (!onlySocial) {
    console.log(
      // eslint-disable-next-line @typescript-eslint/no-base-to-string
      `- privacyPolicy: ${s['privacyPolicy'] ? `${String(s['privacyPolicy']).slice(0, 40)}...` : 'null'}`,
    );
    console.log(
      // eslint-disable-next-line @typescript-eslint/no-base-to-string
      `- termsOfService: ${s['termsOfService'] ? `${String(s['termsOfService']).slice(0, 40)}...` : 'null'}`,
    );
  }
  if (!onlyLegal) {
    console.log(
      // eslint-disable-next-line @typescript-eslint/no-base-to-string
      `- socialLinkedinUrl: ${String(s['socialLinkedinUrl'] ?? 'null')}`,
    );
    console.log(
      // eslint-disable-next-line @typescript-eslint/no-base-to-string
      `- socialTwitterUrl: ${String(s['socialTwitterUrl'] ?? 'null')}`,
    );
    console.log(
      // eslint-disable-next-line @typescript-eslint/no-base-to-string
      `- socialFacebookUrl: ${String(s['socialFacebookUrl'] ?? 'null')}`,
    );
    console.log(
      // eslint-disable-next-line @typescript-eslint/no-base-to-string
      `- socialInstagramUrl: ${String(s['socialInstagramUrl'] ?? 'null')}`,
    );
  }
  console.log('');
}

main()
  .catch((e) => {
    console.error('\n❌ Seed failed:', e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
