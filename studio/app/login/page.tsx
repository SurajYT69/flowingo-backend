"use client";
import { useEffect, useState } from "react";
import { motion } from "motion/react";
import { field } from "@/components/ui/kit";

// Google sign-in through Supabase Auth (implicit flow): Supabase sends the person back here with the
// access token in the URL hash; it is stored in the fg_at cookie, which server.py checks on every call.
// The old dashboard key still works as a fallback (GET /api/login sets its own cookie).
export default function Login() {
  const [cfg, setCfg] = useState<{ supabase_url: string; auth: boolean } | null>(null);
  const [msg, setMsg] = useState("");
  const [showKey, setShowKey] = useState(false);

  useEffect(() => {
    const h = new URLSearchParams(location.hash.slice(1));
    const tok = h.get("access_token");
    if (tok) {
      const secure = location.protocol === "https:" ? "; Secure" : "";
      document.cookie = `fg_at=${tok}; Path=/; Max-Age=${Number(h.get("expires_in") || 3600)}; SameSite=Lax${secure}`;
      location.replace("/");
      return;
    }
    const err = h.get("error_description");
    if (err) setTimeout(() => setMsg(err.replace(/\+/g, " ")));
    fetch("/api/public/config").then((r) => r.json()).then(setCfg).catch(() => setCfg(null));
  }, []);

  const google = () => {
    if (!cfg?.supabase_url) return;
    const to = encodeURIComponent(location.origin + "/login/");
    location.href = `${cfg.supabase_url.replace(/\/$/, "")}/auth/v1/authorize?provider=google&redirect_to=${to}`;
  };

  return (
    <div className="relative grid min-h-dvh place-items-center overflow-hidden px-5">
      <div aria-hidden className="absolute inset-0 bg-[radial-gradient(60%_50%_at_50%_0%,rgb(27_54_209/.12),transparent_70%),radial-gradient(40%_40%_at_80%_100%,rgb(15_20_38/.05),transparent_70%)]" />
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
        className="relative w-full max-w-sm rounded-3xl border border-line bg-white/90 p-8 shadow-[0_30px_80px_-30px_rgb(20_18_31/.35)] backdrop-blur-xl">
        <img src="/brand/flowingo-horizontal.svg" alt="Flowingo" className="h-7 w-auto" />
        <h1 className="mt-8 text-[30px] font-semibold leading-tight">Sign in</h1>
        <p className="mt-2 text-[14px] text-muted-foreground">Flowingo is invite-only. Use the Google account your invite was sent to.</p>
        {msg && <p className="mt-4 rounded-xl bg-rose-50 px-3 py-2 text-[13px] text-rose-700">{msg}</p>}
        <button type="button" onClick={google} disabled={!cfg?.auth}
          className="mt-7 flex h-11 w-full items-center justify-center gap-2.5 rounded-xl border border-line-strong bg-white text-[14px] font-medium shadow-xs transition-[box-shadow,transform] hover:shadow-sm active:scale-[.98] disabled:opacity-50">
          <svg viewBox="0 0 24 24" className="size-4" aria-hidden><path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.4h6.5a5.6 5.6 0 0 1-2.4 3.7v3h3.9c2.3-2.1 3.5-5.2 3.5-8.8z"/><path fill="#34A853" d="M12 24c3.2 0 6-1.1 7.9-2.9l-3.9-3c-1.1.7-2.4 1.2-4 1.2-3.1 0-5.7-2.1-6.6-4.9h-4v3.1A12 12 0 0 0 12 24z"/><path fill="#FBBC05" d="M5.4 14.4a7.2 7.2 0 0 1 0-4.7V6.6h-4a12 12 0 0 0 0 10.9l4-3.1z"/><path fill="#EA4335" d="M12 4.8c1.7 0 3.3.6 4.5 1.8l3.4-3.4A12 12 0 0 0 1.4 6.6l4 3.1C6.3 6.9 8.9 4.8 12 4.8z"/></svg>
          Continue with Google
        </button>
        <button type="button" onClick={() => setShowKey(!showKey)} className="mt-4 w-full text-center text-[12.5px] text-muted-foreground hover:text-ink">{showKey ? "Hide" : "Use a dashboard key instead"}</button>
        {showKey && (
          <form action="/api/login" method="get" className="mt-3 flex gap-2">
            <input name="key" type="password" required autoComplete="current-password" aria-label="Dashboard key" placeholder="Dashboard key" className={field} />
            <button type="submit" className="h-10 shrink-0 rounded-md bg-ink px-4 text-[13px] font-medium text-white">Go</button>
          </form>
        )}
      </motion.div>
    </div>
  );
}
