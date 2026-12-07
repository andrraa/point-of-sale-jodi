import { formatIdr } from "@pos/shared";

export function App() {
  return (
    <main className="min-h-screen flex items-center justify-center bg-slate-50 text-slate-900 p-6">
      <div className="max-w-md w-full rounded-3xl bg-white p-8 shadow-sm border border-slate-200 space-y-2">
        <h1 className="text-xl font-semibold">Point of Sale</h1>
        <p className="text-sm text-slate-600">
          Workspace Phase 0 siap. Contoh format mata uang: {formatIdr(150000)}.
        </p>
      </div>
    </main>
  );
}
