import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/backend";
import { RegisterForm } from "./register-form";

export const instant = false;

export default async function RegisterPage() {
  if (await getCurrentUser()) redirect("/dashboard");

  return (
    <>
      <h1 className="mb-1 text-2xl font-semibold">Register your facility</h1>
      <p className="mb-6 text-sm text-slate-600">
        Your registration will be reviewed before you can sign in.
      </p>
      <RegisterForm />
      <p className="mt-6 text-sm text-slate-600">
        Already registered?{" "}
        <Link href="/login" className="font-medium text-sky-700 underline">
          Sign in
        </Link>
      </p>
    </>
  );
}