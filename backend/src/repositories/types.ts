import type { PrismaClient } from '@db';

export type Tx = Parameters<Parameters<PrismaClient['$transaction']>[0]>[0];
