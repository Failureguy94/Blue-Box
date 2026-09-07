import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { appendFileSync } from 'fs';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../../generated/prisma/client.js';

/**
 * Prisma 7 removed the bundled Rust query engine. The client now runs on the
 * query compiler and requires an explicit driver adapter, so the connection
 * string is supplied here at runtime rather than by the `datasource` block.
 * The URL in `prisma.config.ts` is only read by the Prisma CLI (generate, migrate).
 */
@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy
{
  constructor() {
    const connectionString = process.env.DATABASE_URL;

    if (!connectionString) {
      throw new Error(
        'DATABASE_URL is not set. PrismaService cannot build a driver adapter without it.',
      );
    }

    super({ adapter: new PrismaPg({ connectionString }) });
  }

  async onModuleInit() {
    try {
      await this.$connect();
      // #region agent log
      appendFileSync(
        '/home/sarthak/Blue-Box/.cursor/debug-a8f14c.log',
        JSON.stringify({
          sessionId: 'a8f14c',
          runId: 'pre-fix',
          hypothesisId: 'B',
          location: 'prisma.service.ts:onModuleInit',
          message: 'prisma $connect succeeded',
          data: { ok: true, hasDatabaseUrl: Boolean(process.env.DATABASE_URL) },
          timestamp: Date.now(),
        }) + '\n',
      );
      // #endregion
    } catch (error) {
      // #region agent log
      appendFileSync(
        '/home/sarthak/Blue-Box/.cursor/debug-a8f14c.log',
        JSON.stringify({
          sessionId: 'a8f14c',
          runId: 'pre-fix',
          hypothesisId: 'B',
          location: 'prisma.service.ts:onModuleInit',
          message: 'prisma $connect failed',
          data: {
            ok: false,
            name: (error as Error)?.name,
            err: String((error as Error)?.message ?? error).slice(0, 300),
          },
          timestamp: Date.now(),
        }) + '\n',
      );
      // #endregion
      throw error;
    }
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}
