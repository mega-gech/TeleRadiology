import Link from "next/link";
import { EmailRequestForm } from "../_components/email-request-form";
import { forgotPasswordAction } from "./actions";

export default function ForgotPasswordPage() {
  return (
    <>
      <h1 className="mb-1 text-2xl font-semibold">Reset your password</h1>
      <p className="mb-6 text-sm text-slate-600">
        Enter the email address of your account and we will send you a link to choose a new
        password.
      </p>
      <EmailRequestForm
        action={forgotPasswordAction}
        submitLabel="Send reset link"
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