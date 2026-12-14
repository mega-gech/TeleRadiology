"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { finalizeReportAction, saveDraftAction } from "./actions";

type Values = {
  technique: string;
  findings: string;
  impression: string;
  recommendations: string;
};
type SaveState = "saved" | "unsaved" | "saving" | "error" | "stale";

const AUTOSAVE_MS = 2500;

const TEXTAREA_CLASS =
  "mt-1 block w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-sky-600 focus:outline-none focus:ring-1 focus:ring-sky-600 disabled:bg-slate-100";

const STATE_TEXT: Record<SaveState, string> = {
  saved: "All changes saved",
  unsaved: "Unsaved changes…",
  saving: "Saving…",
  error: "Save failed",
  stale: "Out of date. Reload the page",
};

export function ReportEditor({
  studyId,
  studyNumber,
  initial,
  initialUpdatedAt,
  isAmendment,
}: {
  studyId: string;
  studyNumber: number;
  initial: Values;
  initialUpdatedAt: string;
  isAmendment: boolean;
}) {
  const router = useRouter();
  const [values, setValues] = useState<Values>(initial);
  const [saveState, setSaveState] = useState<SaveState>("saved");
  const [saveError, setSaveError] = useState<string | null>(null);
  const [changeNote, setChangeNote] = useState("");
  const [finalizing, setFinalizing] = useState(false);
  const [finalizeError, setFinalizeError] = useState<string | null>(null);

  const valuesRef = useRef<Values>(initial);
  const updatedAtRef = useRef(initialUpdatedAt);
  const dirtyRef = useRef(false);
  const staleRef = useRef(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const chainRef = useRef<Promise<boolean>>(Promise.resolve(true));

  // Saves the latest text if anything changed. Returns true when nothing is left unsaved.
  const doSave = useCallback(async (): Promise<boolean> => {
    if (staleRef.current) return false;
    if (!dirtyRef.current) return true;

    dirtyRef.current = false;
    setSaveState("saving");
    const snapshot = valuesRef.current;

    let result;
    try {
      result = await saveDraftAction({
        studyId,
        ...snapshot,
        expectedUpdatedAt: updatedAtRef.current,
      });
    } catch {
      dirtyRef.current = true;
      setSaveState("error");
      setSaveError("Could not reach the server. Your text is still here. Press Save now to retry.");
      return false;
    }

    if (!result.ok) {
      if (result.blocked) {
        staleRef.current = true;
        setSaveState("stale");
      } else {
        dirtyRef.current = true;
        setSaveState("error");
      }
      setSaveError(result.error);
      return false;
    }

    updatedAtRef.current = result.updatedAt;
    setSaveError(null);
    // If the radiologist typed more while this save was running, a new save is already scheduled.
    setSaveState(dirtyRef.current ? "unsaved" : "saved");
    return true;
  }, [studyId]);

  // Saves run one at a time, in order, so updatedAt is never used twice.
  const flush = useCallback((): Promise<boolean> => {
    chainRef.current = chainRef.current.then(doSave, doSave);
    return chainRef.current;
  }, [doSave]);

  function update(field: keyof Values, value: string) {
    const next = { ...valuesRef.current, [field]: value };
    valuesRef.current = next;
    setValues(next);
    if (staleRef.current) return;

    dirtyRef.current = true;
    setSaveState("unsaved");
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      void flush();
    }, AUTOSAVE_MS);
  }

  // Leaving the page (in-app navigation) still saves pending text.
  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
      if (dirtyRef.current && !staleRef.current) void flush();
    };
  }, [flush]);

  // Closing the tab or reloading with unsaved text asks for confirmation.
  useEffect(() => {
    if (saveState === "saved") return;
    const handler = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [saveState]);

  function handleSaveNow() {
    if (timerRef.current) clearTimeout(timerRef.current);
    void flush();
  }

  async function handleFinalize() {
    setFinalizeError(null);
    if (!valuesRef.current.findings.trim() || !valuesRef.current.impression.trim()) {
      setFinalizeError("Findings and impression are required before signing.");
      return;
    }
    if (isAmendment && changeNote.trim().length < 5) {
      setFinalizeError("Explain why the report is being amended (at least 5 characters).");
      return;
    }
    const message = isAmendment
      ? `Sign the amendment for study #${studyNumber}? The facility will be notified and can download the new version.`
      : `Sign and release the report for study #${studyNumber}? The facility will be notified and can download the PDF. Further changes will need a documented amendment.`;
    if (!window.confirm(message)) return;

    setFinalizing(true);
    if (timerRef.current) clearTimeout(timerRef.current);

    const saved = await flush();
    if (!saved) {
      setFinalizing(false);
      setFinalizeError("Your latest changes could not be saved, so nothing was signed.");
      return;
    }

    const result = await finalizeReportAction({
      studyId,
      expectedUpdatedAt: updatedAtRef.current,
      changeNote,
    });
    if (!result.ok) {
      setFinalizing(false);
      setFinalizeError(result.error);
      if (result.blocked) {
        staleRef.current = true;
        setSaveState("stale");
      }
      return;
    }
    router.refresh(); // the page now shows the signed report
  }

  const locked = finalizing || saveState === "stale";

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <span
          className={`text-sm ${
            saveState === "error" || saveState === "stale" ? "text-red-600" : "text-slate-500"
          }`}
        >
          {STATE_TEXT[saveState]}
        </span>
        <button
          type="button"
          onClick={handleSaveNow}
          disabled={locked || saveState === "saved"}
          className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50"
        >
          Save now
        </button>
      </div>
      {saveError && (
        <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
          {saveError}
        </p>
      )}

      <div>
        <label htmlFor="technique" className="block text-sm font-medium text-slate-700">
          Technique (optional)
        </label>
        <textarea
          id="technique"
          rows={3}
          maxLength={4000}
          value={values.technique}
          onChange={(event) => update("technique", event.target.value)}
          disabled={locked}
          className={TEXTAREA_CLASS}
        />
      </div>

      <div>
        <label htmlFor="findings" className="block text-sm font-medium text-slate-700">
          Findings
        </label>
        <textarea
          id="findings"
          rows={14}
          maxLength={20000}
          value={values.findings}
          onChange={(event) => update("findings", event.target.value)}
          disabled={locked}
          className={TEXTAREA_CLASS}
        />
      </div>

      <div>
        <label htmlFor="impression" className="block text-sm font-medium text-slate-700">
          Impression
        </label>
        <textarea
          id="impression"
          rows={5}
          maxLength={5000}
          value={values.impression}
          onChange={(event) => update("impression", event.target.value)}
          disabled={locked}
          className={TEXTAREA_CLASS}
        />
      </div>

      <div>
        <label htmlFor="recommendations" className="block text-sm font-medium text-slate-700">
          Recommendations (optional)
        </label>
        <textarea
          id="recommendations"
          rows={4}
          maxLength={5000}
          value={values.recommendations}
          onChange={(event) => update("recommendations", event.target.value)}
          disabled={locked}
          className={TEXTAREA_CLASS}
        />
      </div>

      {isAmendment && (
        <div>
          <label htmlFor="changeNote" className="block text-sm font-medium text-slate-700">
            Reason for amendment (printed on the report)
          </label>
          <textarea
            id="changeNote"
            rows={3}
            maxLength={1000}
            value={changeNote}
            onChange={(event) => setChangeNote(event.target.value)}
            disabled={locked}
            className={TEXTAREA_CLASS}
          />
        </div>
      )}

      {finalizeError && (
        <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
          {finalizeError}
        </p>
      )}

      <button
        type="button"
        onClick={() => void handleFinalize()}
        disabled={locked}
        className="rounded-md bg-green-700 px-4 py-2 text-sm font-medium text-white hover:bg-green-800 disabled:opacity-60"
      >
        {finalizing ? "Signing…" : isAmendment ? "Sign amendment" : "Sign and release report"}
      </button>
    </div>
  );
}