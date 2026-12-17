-- Migrate string status/role columns to PostgreSQL enums (issue #5):
--   tasks.status        -> "TaskStatus"  (ACTIVE | COMPLETED | EXPIRED)
--   task_claims.status  -> "ClaimStatus" (active | expired | released)
--   "User".role         -> "UserRole"    (user | validator | admin)
--
-- Pre-flight: fail the migration if any existing row cannot be mapped to a
-- valid enum value. This runs before any DDL and before any UPDATE, so an
-- unknown value aborts the migration without leaving partial changes behind.
DO $$
DECLARE
    bad text;
BEGIN
    SELECT string_agg(DISTINCT status, ', ')
      INTO bad
      FROM "tasks"
     WHERE UPPER(BTRIM(status)) NOT IN ('ACTIVE', 'COMPLETED', 'EXPIRED');
    IF bad IS NOT NULL THEN
        RAISE EXCEPTION 'tasks.status contains unmappable values: %', bad;
    END IF;

    SELECT string_agg(DISTINCT status, ', ')
      INTO bad
      FROM "task_claims"
     WHERE LOWER(BTRIM(status)) NOT IN ('active', 'expired', 'released');
    IF bad IS NOT NULL THEN
        RAISE EXCEPTION 'task_claims.status contains unmappable values: %', bad;
    END IF;

    SELECT string_agg(DISTINCT role, ', ')
      INTO bad
      FROM "User"
     WHERE LOWER(BTRIM(role)) NOT IN ('user', 'validator', 'admin');
    IF bad IS NOT NULL THEN
        RAISE EXCEPTION '"User".role contains unmappable values: %', bad;
    END IF;
END
$$;

-- Data cleaning: canonicalize the known case/whitespace variants before the
-- type change (e.g. 'Completed' -> 'COMPLETED', 'Active' -> 'active',
-- ' Validator ' -> 'validator'). The pre-flight check above guarantees only
-- canonical values remain after these updates.
UPDATE "tasks"
   SET status = UPPER(BTRIM(status))
 WHERE status IS DISTINCT FROM UPPER(BTRIM(status));

UPDATE "task_claims"
   SET status = LOWER(BTRIM(status))
 WHERE status IS DISTINCT FROM LOWER(BTRIM(status));

UPDATE "User"
   SET role = LOWER(BTRIM(role))
 WHERE role IS DISTINCT FROM LOWER(BTRIM(role));

-- CreateEnum
CREATE TYPE "TaskStatus" AS ENUM ('ACTIVE', 'COMPLETED', 'EXPIRED');
CREATE TYPE "ClaimStatus" AS ENUM ('active', 'expired', 'released');
CREATE TYPE "UserRole" AS ENUM ('user', 'validator', 'admin');

-- AlterColumn tasks.status (drop defaults first; text defaults cannot be cast
-- automatically when the column type changes)
ALTER TABLE "tasks" ALTER COLUMN "status" DROP DEFAULT;
ALTER TABLE "tasks" ALTER COLUMN "status" TYPE "TaskStatus" USING "status"::"TaskStatus";
ALTER TABLE "tasks" ALTER COLUMN "status" SET DEFAULT 'ACTIVE';

-- AlterColumn task_claims.status
ALTER TABLE "task_claims" ALTER COLUMN "status" DROP DEFAULT;
ALTER TABLE "task_claims" ALTER COLUMN "status" TYPE "ClaimStatus" USING "status"::"ClaimStatus";
ALTER TABLE "task_claims" ALTER COLUMN "status" SET DEFAULT 'active';

-- AlterColumn "User".role
ALTER TABLE "User" ALTER COLUMN "role" DROP DEFAULT;
ALTER TABLE "User" ALTER COLUMN "role" TYPE "UserRole" USING "role"::"UserRole";
ALTER TABLE "User" ALTER COLUMN "role" SET DEFAULT 'user';

-- Rollback path (manual; reverse the steps in order):
--   ALTER TABLE "User" ALTER COLUMN "role" DROP DEFAULT;
--   ALTER TABLE "User" ALTER COLUMN "role" TYPE TEXT USING "role"::text;
--   ALTER TABLE "User" ALTER COLUMN "role" SET DEFAULT 'user';
--   ALTER TABLE "task_claims" ALTER COLUMN "status" DROP DEFAULT;
--   ALTER TABLE "task_claims" ALTER COLUMN "status" TYPE TEXT USING "status"::text;
--   ALTER TABLE "task_claims" ALTER COLUMN "status" SET DEFAULT 'active';
--   ALTER TABLE "tasks" ALTER COLUMN "status" DROP DEFAULT;
--   ALTER TABLE "tasks" ALTER COLUMN "status" TYPE TEXT USING "status"::text;
--   ALTER TABLE "tasks" ALTER COLUMN "status" SET DEFAULT 'ACTIVE';
--   DROP TYPE "UserRole";
--   DROP TYPE "ClaimStatus";
--   DROP TYPE "TaskStatus";
