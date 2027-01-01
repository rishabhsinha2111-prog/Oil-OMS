"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

const BRAND = "#0f2942";

function Eye({ off }: { off: boolean }) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {off ? (
        <>
          <path d="M9.88 9.88a3 3 0 1 0 4.24 4.24" />
          <path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68" />
          <path d="M6.61 6.61A13.53 13.53 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61" />
          <line x1="2" y1="2" x2="22" y2="22" />
        </>
      ) : (
        <>
          <path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z" />
          <circle cx="12" cy="12" r="3" />
        </>
      )}
    </svg>
  );
}

export default function LoginPage() {
  const [name, setName] = useState("");
  const [pin, setPin] = useState("");
  const [showPin, setShowPin] = useState(false);
  const [error, setError] = useState("");
  const [shakeKey, setShakeKey] = useState(0);
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const router = useRouter();

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (loading || done) return; // no double submit
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, pin }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not sign in. Try again.");
        setShakeKey((k) => k + 1);
        setLoading(false);
        return;
      }
      setDone(true); // real success: show the tick, then go
      const go = () => {
        if (data.role === "purchase") router.push("/purchase");
        else if (data.role === "sales") router.push("/sales");
        else if (data.role === "warehouse") router.push("/warehouse");
        else router.push("/dashboard");
        router.refresh();
      };
      setTimeout(go, 400);
    } catch {
      setError("No connection. Check your internet and try again.");
      setShakeKey((k) => k + 1);
      setLoading(false);
    }
  }

  const input =
    "w-full bg-white text-slate-900 border border-slate-300 rounded-lg px-3 py-3 text-base placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0f2942]/40 focus:border-[#0f2942] disabled:bg-slate-100";

  return (
    <main
      className="relative min-h-[100dvh] overflow-hidden flex items-center justify-center px-4 py-8"
      style={{ background: `linear-gradient(160deg, ${BRAND} 0%, #1b4a73 100%)` }}
    >
      {/* soft drifting shapes (decorative) */}
      <div aria-hidden="true" className="login-drift-a pointer-events-none absolute -top-24 -start-24 w-80 h-80 rounded-full bg-white/10 blur-2xl" />
      <div aria-hidden="true" className="login-drift-b pointer-events-none absolute -bottom-28 -end-20 w-96 h-96 rounded-full bg-sky-300/10 blur-3xl" />

      <div className="relative w-full max-w-sm">
        <div className="login-rise text-center mb-6">
          <div className="login-float inline-flex items-center justify-center w-20 h-20 rounded-2xl bg-white shadow-lg">
            <img src="/rmc-icon-192.png" alt="" className="w-14 h-14 object-contain" />
          </div>
          <h1 className="mt-4 text-2xl font-semibold text-white">RMC Oil Sauda</h1>
          <p className="text-sm text-sky-100">Sign in with your name and PIN</p>
        </div>

        <form
          key={shakeKey}
          onSubmit={handleSubmit}
          noValidate={false}
          className={`login-rise-2 bg-white rounded-2xl shadow-xl p-6 space-y-4 text-start ${shakeKey ? "login-shake" : ""}`}
        >
          <div>
            <label htmlFor="login-name" className="text-sm font-medium text-slate-700">Name</label>
            <input
              id="login-name"
              className={`${input} mt-1`}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Ganesh"
              autoComplete="username"
              autoCapitalize="words"
              disabled={loading || done}
              required
            />
          </div>

          <div>
            <label htmlFor="login-pin" className="text-sm font-medium text-slate-700">PIN</label>
            <div className="relative mt-1">
              <input
                id="login-pin"
                type={showPin ? "text" : "password"}
                inputMode="numeric"
                className={`${input} pe-12`}
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                placeholder="4-digit PIN"
                autoComplete="current-password"
                disabled={loading || done}
                required
              />
              <button
                type="button"
                onClick={() => setShowPin((v) => !v)}
                aria-label={showPin ? "Hide PIN" : "Show PIN"}
                aria-pressed={showPin}
                className="absolute inset-y-0 end-0 w-12 flex items-center justify-center text-slate-500 hover:text-slate-800 rounded-e-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0f2942]/40"
              >
                <Eye off={showPin} />
              </button>
            </div>
          </div>

          {error && (
            <p role="alert" className="flex items-start gap-2 text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
              <svg className="mt-0.5 shrink-0" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx="12" cy="12" r="10" /><line x1="12" y1="8" x2="12" y2="12" /><line x1="12" y1="16" x2="12.01" y2="16" />
              </svg>
              <span>{error}</span>
            </p>
          )}

          <button
            type="submit"
            disabled={loading || done}
            aria-busy={loading}
            className={`w-full min-h-[48px] rounded-lg font-semibold text-white flex items-center justify-center gap-2 transition-all duration-150 active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#0f2942] disabled:cursor-not-allowed ${
              done ? "bg-emerald-700" : "bg-[#0f2942] hover:bg-[#16385a] disabled:opacity-70"
            }`}
          >
            {done ? (
              <>
                <svg className="login-pop" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12" /></svg>
                Signed in
              </>
            ) : loading ? (
              <>
                <svg className="login-spin" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" aria-hidden="true"><path d="M21 12a9 9 0 1 1-6.2-8.55" /></svg>
                Signing in…
              </>
            ) : (
              "Sign in"
            )}
          </button>
        </form>
      </div>
      <span className="sr-only" aria-live="polite">{done ? "Signed in" : loading ? "Signing in" : ""}</span>
    </main>
  );
}
