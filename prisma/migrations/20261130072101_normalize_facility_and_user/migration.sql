-- CreateEnum
CREATE TYPE "FacilityStatus" AS ENUM ('PENDING', 'ACTIVE', 'SUSPENDED');
CREATE TYPE "UserRole" AS ENUM ('ADMIN', 'RADIOLOGIST', 'FACILITY_STAFF');

-- CreateTable
CREATE TABLE "facilities" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "name" TEXT NOT NULL,
    "type" "FacilityType" NOT NULL,
    "status" "FacilityStatus" NOT NULL DEFAULT 'PENDING',
    "licenseNumber" TEXT,
    "phone" TEXT NOT NULL,
    "addressLine" TEXT NOT NULL,
    "city" TEXT NOT NULL,
    "region" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "facilities_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "facilities_licenseNumber_key" ON "facilities"("licenseNumber");

-- users: change column types (text -> uuid, timestamp -> timestamptz)
ALTER TABLE "users" ALTER COLUMN "id" TYPE UUID USING "id"::uuid;
ALTER TABLE "users" ALTER COLUMN "id" SET DEFAULT uuidv7();
ALTER TABLE "users" ALTER COLUMN "createdAt" TYPE TIMESTAMPTZ(3) USING "createdAt" AT TIME ZONE 'UTC';
ALTER TABLE "users" ALTER COLUMN "updatedAt" TYPE TIMESTAMPTZ(3) USING "updatedAt" AT TIME ZONE 'UTC';

-- users: add new columns (role/fullName nullable until backfilled)
ALTER TABLE "users"
    ADD COLUMN "facilityId" UUID,
    ADD COLUMN "role" "UserRole",
    ADD COLUMN "fullName" TEXT,
    ADD COLUMN "isActive" BOOLEAN NOT NULL DEFAULT true,
    ADD COLUMN "lastLoginAt" TIMESTAMPTZ(3),
    ALTER COLUMN "phone" DROP NOT NULL;

-- Data move: one facility per existing user row.
-- The facility reuses the user's id as its own id (one-time mapping, so the link is exact).
-- address -> addressLine; city is unknown for legacy data and gets a placeholder.
INSERT INTO "facilities" ("id", "name", "type", "status", "phone", "addressLine", "city", "createdAt", "updatedAt")
SELECT "id", "facilityName", "facilityType", 'ACTIVE'::"FacilityStatus", "phone", "address", 'Unknown', "createdAt", "updatedAt"
FROM "users";

UPDATE "users"
SET "facilityId" = "id",
    "role"       = 'FACILITY_STAFF'::"UserRole",
    "fullName"   = "contactPerson",
    "phone"      = NULL;

-- Tighten and drop the old facility columns
ALTER TABLE "users"
    ALTER COLUMN "role" SET NOT NULL,
    ALTER COLUMN "fullName" SET NOT NULL,
    DROP COLUMN "facilityName",
    DROP COLUMN "facilityType",
    DROP COLUMN "contactPerson",
    DROP COLUMN "address";

-- Foreign key + index
ALTER TABLE "users" ADD CONSTRAINT "users_facilityId_fkey"
    FOREIGN KEY ("facilityId") REFERENCES "facilities"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "users_facilityId_idx" ON "users"("facilityId");

-- Rules Prisma can't express:
-- (1) only FACILITY_STAFF belong to a facility, and they must belong to one
ALTER TABLE "users" ADD CONSTRAINT "users_facility_role_check" CHECK (
    ("role" = 'FACILITY_STAFF' AND "facilityId" IS NOT NULL) OR
    ("role" <> 'FACILITY_STAFF' AND "facilityId" IS NULL)
);
-- (2) at most ONE radiologist can ever exist (partial unique index)
CREATE UNIQUE INDEX "users_single_radiologist_key" ON "users"("role") WHERE "role" = 'RADIOLOGIST';
