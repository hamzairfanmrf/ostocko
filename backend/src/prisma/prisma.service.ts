import { Injectable, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@db';

@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy
{
  constructor(config: ConfigService) {
    const databaseUrl = config.getOrThrow<string>('DATABASE_URL');
    const adapter = new PrismaPg({
      connectionString: databaseUrl,
      ...(shouldUseSsl(databaseUrl, config.get<string>('DATABASE_SSL'))
        ? { ssl: { rejectUnauthorized: false } }
        : {}),
    });
    super({ adapter });
  }

  async onModuleInit(): Promise<void> {
    await this.$connect();
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }
}

/**
 * Whether to encrypt the database connection.
 *  - DATABASE_SSL=true|false decides when set;
 *  - otherwise `sslmode=disable` in the URL switches it off;
 *  - otherwise SSL is used for every host except localhost (managed
 *    databases require it; a database on the same machine does not offer it).
 * A database in the same Docker network (host `postgres`) is not localhost,
 * so docker-compose sets DATABASE_SSL=false explicitly.
 */
export function shouldUseSsl(
  databaseUrl: string,
  override: string | undefined,
): boolean {
  const flag = override?.trim().toLowerCase();
  if (flag === 'true' || flag === '1') return true;
  if (flag === 'false' || flag === '0') return false;
  if (/[?&]sslmode=disable\b/i.test(databaseUrl)) return false;
  return !(
    databaseUrl.includes('localhost') || databaseUrl.includes('127.0.0.1')
  );
}
