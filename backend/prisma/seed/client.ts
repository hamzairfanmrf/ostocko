/**
 * prisma/seed/client.ts
 * Shared Prisma client instance for all seed files.
 * Uses the PrismaPg driver adapter (required by Prisma v7).
 */
import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../../src/prisma/generated/client.js';

const adapter = new PrismaPg({
  connectionString: process.env.DATABASE_URL as string,
});

export const prisma = new PrismaClient({ adapter });
