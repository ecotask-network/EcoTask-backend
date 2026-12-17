/**
 * DB-backed verification for issue #5: Task.status, TaskClaim.status and
 * User.role are PostgreSQL enums, so out-of-enum values are rejected by the
 * database itself rather than silently stored.
 *
 * Requires a reachable PostgreSQL with migrations applied (CI provides one).
 * When no database is reachable the suite skips instead of failing, matching
 * tests/integration/index-verification.test.ts.
 */
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();
const RUN = `enum-test-${Date.now()}`;

let dbAvailable = false;

beforeAll(async () => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    dbAvailable = true;
  } catch {
    console.warn(
      '[enum-constraints] database unavailable — skipping suite (start Postgres and re-run)',
    );
  }
});

afterAll(async () => {
  if (dbAvailable) {
    await prisma.$executeRawUnsafe(`DELETE FROM "task_claims" WHERE id LIKE '${RUN}-%'`);
    await prisma.$executeRawUnsafe(`DELETE FROM "tasks" WHERE id LIKE '${RUN}-%'`);
    await prisma.$executeRawUnsafe(`DELETE FROM "User" WHERE id LIKE '${RUN}-%'`);
  }
  await prisma.$disconnect();
});

describe('Issue #5: enum columns reject out-of-enum values', () => {
  it('rejects an unknown Task.status', async () => {
    if (!dbAvailable) return;
    await expect(
      prisma.$executeRawUnsafe(
        `INSERT INTO "tasks" ("id", "title", "type", "reward_amount_micros", "lat", "lng", "status")
         VALUES ('${RUN}-bad-task', 'Bad status', 'cleanup', 1, 0, 0, 'actvie')`,
      ),
    ).rejects.toThrow();
  });

  it('rejects an unknown User.role', async () => {
    if (!dbAvailable) return;
    await expect(
      prisma.$executeRawUnsafe(
        `INSERT INTO "User" ("id", "wallet", "role", "updated_at")
         VALUES ('${RUN}-bad-user', '${RUN}-bad-wallet', 'validatr', NOW())`,
      ),
    ).rejects.toThrow();
  });

  it('rejects an unknown TaskClaim.status', async () => {
    if (!dbAvailable) return;
    await prisma.$executeRawUnsafe(
      `INSERT INTO "User" ("id", "wallet", "role", "updated_at")
       VALUES ('${RUN}-claim-user', '${RUN}-claim-wallet', 'user', NOW())`,
    );
    await prisma.$executeRawUnsafe(
      `INSERT INTO "tasks" ("id", "title", "type", "reward_amount_micros", "lat", "lng")
       VALUES ('${RUN}-claim-task', 'Claim task', 'cleanup', 1, 0, 0)`,
    );

    await expect(
      prisma.$executeRawUnsafe(
        `INSERT INTO "task_claims" ("id", "user_id", "task_id", "status", "expires_at")
         VALUES ('${RUN}-bad-claim', '${RUN}-claim-user', '${RUN}-claim-task', 'actvie', NOW() + INTERVAL '1 day')`,
      ),
    ).rejects.toThrow();
  });

  it('accepts valid enum values', async () => {
    if (!dbAvailable) return;
    await expect(
      prisma.$executeRawUnsafe(
        `INSERT INTO "tasks" ("id", "title", "type", "reward_amount_micros", "lat", "lng", "status")
         VALUES ('${RUN}-good-task', 'Good status', 'cleanup', 1, 0, 0, 'ACTIVE')`,
      ),
    ).resolves.toBe(1);
  });
});
