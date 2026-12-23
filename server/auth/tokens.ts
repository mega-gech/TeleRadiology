import { createHash, randomBytes } from "node:crypto";

export const RESET_TTL_MS = 30 * 60 * 1000;
export const VERIFY_TTL_MS = 24 * 60 * 60 * 1000;

// 32 random bytes encode to exactly 43 URL-safe characters.
export const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

export function generateToken(): string {
  return randomBytes(32).toString("base64url");
}

/** Only this hash is stored. The token itself exists only in the email link. */
export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}