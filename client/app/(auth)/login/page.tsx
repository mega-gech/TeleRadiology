import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/backend";
import { LoginForm } from "./login-form";

export const instant = false;

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ registered?: string }>;
}) {
  // Database-verified check: a stale cookie does not trigger a redirect loop.
  if (await getCurrentUser()) redirect("/dashboard");
  const { registered } = await searchParams;

  return (
    <>
      <h1 className="mb-6 text-2xl font-semibold">Sign in to TeleRadiology</h1>
      {registered && (
        <p className="mb-4 rounded-md bg-green-50 px-3 py-2 text-sm text-green-800">
          Registration received. You can sign in once your facility has been approved.
        </p>
      )}
      <LoginForm />
        <p className="mt-4 text-sm text-slate-600">
        <Link href="/forgot-password" className="font-medium text-sky-700 underline">
          Forgot your password?
        </Link>
      </p>
      <p className="mt-6 text-sm text-slate-600">
        New facility?{" "}
        <Link href="/register" className="font-medium text-sky-700 underline">
          Register here
        </Link>
      </p>
    </>
  );
}