import { Suspense, type ReactNode } from "react";
import { AppHeader } from "./app-header";

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <>
      <Suspense fallback={<div className="h-14 border-b border-slate-200 bg-white" />}>
        <AppHeader />
      </Suspense>
      {children}
    </>
  );
}