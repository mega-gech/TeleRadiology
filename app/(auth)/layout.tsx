export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-10 text-slate-900">
      <div className="w-full max-w-lg rounded-lg bg-white p-8 shadow">
        {children}
      </div>
    </main>
  );
}