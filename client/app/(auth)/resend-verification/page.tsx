import Link from "next/link";
import { EmailRequestForm } from "../_components/email-request-form";
import { resendVerificationAction } from "./actions";

export default function ResendVerificationPage() {
  return (
    <>
      <h1 className="mb-1 text-2xl font-semibold">Resend verification email</h1>
      <p className="mb-6 text-sm text-slate-600">
        Enter the email address you registered with and we will send a new confirmation link.
      </p>
      <EmailRequestForm
        action={resendVerificationAction}
        submitLabel="Send new link"
        pendingLabel="Sending…"
      />
      <p className="mt-6 text-sm text-slate-600">
        <Link href="/login" className="font-medium text-sky-700 underline">
          Back to sign in
        </Link>
      </p>
    </>
  );
}