import "server-only";
import bcrypt from "bcryptjs";

const COST = 6; // same as the seed script

// Compared against when no user matches, so response time doesn't reveal
// whether an email exists.
const DUMMY_HASH = bcrypt.hashSync("timing-equalizer-not-a-real-password", COST);

export function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, COST);
}

export async function verifyPassword(
  password: string,
  hash: string | null,
): Promise<boolean> {
  const matches = await bcrypt.compare(password, hash ?? DUMMY_HASH);
  return hash !== null && matches;
}