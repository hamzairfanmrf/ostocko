/**
 * Emergency recovery: clears a user's two-step sign-in from the command line.
 *
 * For the case the app cannot solve by itself — the platform owner lost both
 * their phone and their recovery codes, so nobody is left who can press
 * "Reset two-step sign-in" for them. It needs shell access to the server,
 * which is the proof of authority here.
 *
 *   Local:   pnpm admin:reset-2fa owner@example.com
 *   Docker:  docker compose exec api node_modules/.bin/tsx prisma/reset-two-factor.ts owner@example.com
 *
 * The user keeps their password. They are signed out everywhere and set up a
 * new authenticator at their next sign-in.
 */
import { prisma } from './seed/client.js';

async function main() {
  const email = process.argv[2]?.trim().toLowerCase();
  if (!email || !email.includes('@')) {
    console.error('Usage: tsx prisma/reset-two-factor.ts <email>');
    process.exit(2);
  }

  const user = await prisma.user.findFirst({
    where: { email: { equals: email, mode: 'insensitive' }, deletedAt: null },
    select: { id: true, email: true, userType: true },
  });
  if (!user) {
    console.error(`No active user with email ${email}.`);
    process.exit(1);
  }

  const [removed, sessions] = await prisma.$transaction([
    prisma.userTwoFactor.deleteMany({ where: { userId: user.id } }),
    prisma.refreshToken.updateMany({
      where: { userId: user.id, revokedAt: null },
      data: { revokedAt: new Date() },
    }),
  ]);

  console.log(
    removed.count > 0
      ? `Two-step sign-in reset for ${user.email} (${user.userType}).`
      : `${user.email} had no two-step sign-in set up — nothing to reset.`,
  );
  console.log(`${sessions.count} active session(s) signed out.`);
  if (user.userType === 'PLATFORM') {
    console.log('They will set up a new authenticator at their next sign-in.');
  }
}

main()
  .catch((err) => {
    console.error('Reset failed:', err instanceof Error ? err.message : err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
