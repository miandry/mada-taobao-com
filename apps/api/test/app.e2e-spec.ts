import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from './../src/app.module.js';
import { PrismaService } from './../src/prisma/prisma.service.js';

describe('AppController (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;

  beforeEach(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    await app.init();
    prisma = moduleFixture.get(PrismaService);
  });

  it('/ (GET) returns the bilingual API envelope', () => {
    return request(app.getHttpServer())
      .get('/')
      .expect(200)
      .expect(({ body }) => {
        expect(body).toMatchObject({ success: true, code: 'OK', locale: 'fr', data: { service: 'MadaTaobao API' } });
      });
  });

  it('executes queries and atomic transactions via PrismaService against PostgreSQL 17', async () => {
    const ping = await prisma.$queryRaw<Array<{ ok: number }>>`SELECT 1 AS ok`;
    expect(ping).toEqual([{ ok: 1 }]);

    const txResult = await prisma.$transaction(async (tx) => {
      const rows = await tx.$queryRaw<Array<{ sum: number }>>`SELECT (1 + 2)::int AS sum`;
      return rows[0]?.sum;
    });
    expect(txResult).toBe(3);

    await expect(
      prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT 1`;
        throw new Error('simulated_rollback');
      }),
    ).rejects.toThrow('simulated_rollback');
  });

  afterEach(async () => {
    await app.close();
  });
});
