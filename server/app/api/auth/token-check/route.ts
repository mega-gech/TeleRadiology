import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { hashToken, TOKEN_PATTERN } from "@/auth/tokens";

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const purposeParam = params.get("purpose");
  const token = params.get("token") ?? "";

  const purpose =
    purposeParam === "reset"
      ? ("PASSWORD_RESET" as const)
      : purposeParam === "verify"
        ? ("EMAIL_VERIFICATION" as const)
        : null;
  if (!purpose || !TOKEN_PATTERN.test(token)) return NextResponse.json({ valid: false });

  const row = await prisma.authToken.findUnique({
    where: { tokenHash: hashToken(token) },
    select: {
      purpose: true,
      usedAt: true,
      expiresAt: true,
      user: { select: { isActive: true } },
    },
  });

  const valid =
    row !== null &&
    row.purpose === purpose &&
    row.usedAt === null &&
    row.expiresAt > new Date() &&
    row.user.isActive;
  return NextResponse.json({ valid });
}