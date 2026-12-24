import Link from "next/link";

export default function ResetDonePage() {
  return (
    <>
      <h1 className="mb-3 text-2xl font-semibold">Password changed</h1>
      <p className="mb-6 text-sm text-slate-600">
        Your password has been changed and every device was signed out. Sign in with your new
        password.
      </p>
      <Link
        href="/login"
        className="inline-block rounded-md bg-sky-700 px-4 py-2 text-sm font-medium text-white hover:bg-sky-800"
      >
        Go to sign in
      </Link>
    </>
  );
}