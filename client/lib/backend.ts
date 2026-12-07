import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";

export const SESSION_COOKIE = "tr_session";

export type CurrentUser = {
  id: string;
  email: string;
  fullName: string;
  role: "ADMIN" | "RADIOLOGIST" | "FACILITY_STAFF";
  facility: { id: string; name: string } | null;
};

export function getBackendUrl(path: string): URL {
  const configuredUrl = process.env.BACKEND_URL;
  if (!configuredUrl) {
    throw new Error("BACKEND_URL is not configured");
  }

  const url = new URL(configuredUrl);
  if (process.env.NODE_ENV === "production" && url.protocol !== "https:") {
    throw new Error("BACKEND_URL must use HTTPS in production");
  }
  return new URL(path, url);
}

async function copySessionCookie(setCookie: string | null): Promise<void> {
  if (!setCookie) return;

  const [cookiePair, ...attributes] = setCookie.split(";");
  const separator = cookiePair.indexOf("=");
  const name = cookiePair.slice(0, separator).trim();
  const value = cookiePair.slice(separator + 1);
  if (separator < 0 || name !== SESSION_COOKIE) {
    throw new Error("Backend returned an unexpected session cookie");
  }

  const options: {
    httpOnly: boolean;
    secure: boolean;
    sameSite: "lax" | "strict" | "none";
    path: string;
    maxAge?: number;
  } = {
    httpOnly: attributes.some((attribute) => attribute.trim().toLowerCase() === "httponly"),
    secure: attributes.some((attribute) => attribute.trim().toLowerCase() === "secure"),
    sameSite: "lax",
    path: "/",
  };

  for (const attribute of attributes) {
    const [key, ...parts] = attribute.trim().split("=");
    const attributeValue = parts.join("=");
    if (key.toLowerCase() === "samesite" &&
        ["lax", "strict", "none"].includes(attributeValue.toLowerCase())) {
      options.sameSite = attributeValue.toLowerCase() as typeof options.sameSite;
    } else if (key.toLowerCase() === "path" && attributeValue) {
      options.path = attributeValue;
    } else if (key.toLowerCase() === "max-age") {
      const maxAge = Number(attributeValue);
      if (Number.isFinite(maxAge)) options.maxAge = maxAge;
    }
  }

  const cookieStore = await cookies();
  if (value === "" || options.maxAge === 0) {
    cookieStore.delete(name);
  } else {
    cookieStore.set(name, value, options);
  }
}

export async function postBackend<T>(
  path: string,
  body: Record<string, unknown>,
): Promise<T> {
  const incomingHeaders = await headers();
  const origin = incomingHeaders.get("origin");
  if (!origin) {
    throw new Error("The frontend request is missing its Origin header");
  }

  const forwardedHeaders = new Headers({
    "content-type": "application/json",
    origin,
  });
  const sessionToken = (await cookies()).get(SESSION_COOKIE)?.value;
  if (sessionToken) {
    forwardedHeaders.set("cookie", `${SESSION_COOKIE}=${sessionToken}`);
  }
  for (const name of ["x-forwarded-for", "x-real-ip", "user-agent"]) {
    const value = incomingHeaders.get(name);
    if (value) forwardedHeaders.set(name, value);
  }

  const response = await fetch(getBackendUrl(path), {
    method: "POST",
    headers: forwardedHeaders,
    body: JSON.stringify(body),
    cache: "no-store",
  });
  const result = await response.json() as T;

  await copySessionCookie(response.headers.get("set-cookie"));
    if (
    response.status === 403 &&
    (result as unknown as { code?: string }).code === "ORIGIN_NOT_ALLOWED"
  ) {
    throw new Error("Backend rejected the frontend origin");
  }
  if (response.status >= 500) {
    throw new Error(`Backend request failed with status ${response.status}`);
  }

  return result;
}

export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const sessionToken = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!sessionToken) return null;

  const response = await fetch(getBackendUrl("/api/auth/session"), {
    headers: { cookie: `${SESSION_COOKIE}=${sessionToken}` },
    cache: "no-store",
  });
  if (response.status === 401) return null;
  if (!response.ok) {
    throw new Error(`Backend session check failed with status ${response.status}`);
  }

  const result = await response.json() as { user: CurrentUser };
  return result.user;
});

export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}


export async function getBackend<T>(
  path: string,
): Promise<{ status: number; data: T | null }> {
  const sessionToken = (await cookies()).get(SESSION_COOKIE)?.value;
  const response = await fetch(getBackendUrl(path), {
    headers: sessionToken ? { cookie: `${SESSION_COOKIE}=${sessionToken}` } : undefined,
    cache: "no-store",
  });
  if (response.status >= 500) {
    throw new Error(`Backend request failed with status ${response.status}`);
  }
  const data = response.ok ? ((await response.json()) as T) : null;
  return { status: response.status, data };
}
