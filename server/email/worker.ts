import { appBaseUrl, getSmtpSettings } from "./config";
import { queueNotificationEmails } from "./queue";
import { issueMissingVerificationEmails } from "./verification";
import { sendDueEmails } from "./send";

const INTERVAL_MS = 15_000;

type WorkerState = { timer?: ReturnType<typeof setInterval>; running: boolean };
const globalForWorker = globalThis as unknown as { emailWorker?: WorkerState };

export async function runEmailCycle(): Promise<void> {
  await queueNotificationEmails();
  await issueMissingVerificationEmails();
  await sendDueEmails();
}

export function startEmailWorker(): void {
  if (globalForWorker.emailWorker) return; // already running (for example after a hot reload)

  if (!getSmtpSettings()) {
    console.warn("[email] SMTP is not configured, so no emails will be sent.");
    return;
  }
  if (!appBaseUrl()) {
    console.warn("[email] APP_URL is not set or invalid, so emails will have no links.");
  }

  const state: WorkerState = { running: false };
  globalForWorker.emailWorker = state;

  const tick = async () => {
    if (state.running) return; // never run two cycles at once
    state.running = true;
    try {
      await runEmailCycle();
    } catch (error) {
      console.error("[email] cycle failed:", error instanceof Error ? error.message : "unknown error");
    } finally {
      state.running = false;
    }
  };

  state.timer = setInterval(() => void tick(), INTERVAL_MS);
  state.timer.unref(); // never keeps the process alive on its own
  void tick();
  console.log("[email] worker started.");
}