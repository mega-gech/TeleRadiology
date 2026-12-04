import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import { PrismaPg } from "@prisma/adapter-pg";
import bcrypt from "bcryptjs";
import { PrismaClient } from "../generated/prisma/client";

dotenv.config({
  path: path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../server/.env"),
});

const BCRYPT_COST = 12;
const MIN_PASSWORD_LENGTH = 6;

function required(name: string): string {
  const value = process.env[name];
  if (!value || value.trim() === "") {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

function readAccount(prefix: "ADMIN" | "RADIOLOGIST") {
  const email = required(`SEED_${prefix}_EMAIL`).trim().toLowerCase();
  const password = required(`SEED_${prefix}_PASSWORD`);
  const fullName = required(`SEED_${prefix}_NAME`).trim();
  if (password.length < MIN_PASSWORD_LENGTH) {
    throw new Error(
      `SEED_${prefix}_PASSWORD must be at least ${MIN_PASSWORD_LENGTH} characters`,
    );
  }
  return { email, password, fullName };
}

async function main() {
  const adapter = new PrismaPg({ connectionString: required("DATABASE_URL") });
  const prisma = new PrismaClient({ adapter });

  try {
    const admin = readAccount("ADMIN");
    const radiologist = readAccount("RADIOLOGIST");

    if (admin.email === radiologist.email) {
      throw new Error("Admin and radiologist must use different emails");
    }

    // The database allows only one radiologist; fail with a clear message
    // instead of a raw unique-violation if a different one already exists.
    const existingRadiologist = await prisma.user.findFirst({
      where: { role: "RADIOLOGIST" },
      select: { email: true },
    });
    if (existingRadiologist && existingRadiologist.email !== radiologist.email) {
      throw new Error(
        `A radiologist already exists (${existingRadiologist.email}). ` +
          "Only one is allowed; refusing to create another.",
      );
    }

    for (const [role, account] of [
      ["ADMIN", admin],
      ["RADIOLOGIST", radiologist],
    ] as const) {
      const existing = await prisma.user.findUnique({
        where: { email: account.email },
        select: { role: true },
      });

      if (existing) {
        if (existing.role !== role) {
          throw new Error(
            `${account.email} already exists with role ${existing.role}, expected ${role}`,
          );
        }
        console.log(`${role}: ${account.email} already exists, left unchanged`);
        continue;
      }

      await prisma.user.create({
        data: {
          role,
          fullName: account.fullName,
          email: account.email,
          passwordHash: await bcrypt.hash(account.password, BCRYPT_COST),
          // facilityId stays null: required by users_facility_role_check
        },
      });
      console.log(`${role}: created ${account.email}`);
    }
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});