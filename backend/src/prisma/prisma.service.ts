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
    const isLocalhost =
      databaseUrl.includes('localhost') || databaseUrl.includes('127.0.0.1');

    const adapter = new PrismaPg({
      connectionString: databaseUrl,
      // Only enable SSL for non-localhost connections (production/managed databases)
      ...(isLocalhost
        ? {}
        : {
            ssl: {
              rejectUnauthorized: false,
            },
          }),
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
