"use client";
import { useEffect, useState } from "react";
import { motion } from "motion/react";
import { btn, field } from "@/components/ui/kit";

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
    <div className="grid min-h-dvh place-items-center bg-page px-5 py-10">
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
        className="grid w-full max-w-3xl overflow-hidden rounded-3xl bg-card shadow-[0_0_0_1px_var(--line),0_30px_80px_-30px_rgb(15_20_38/.3)] md:grid-cols-2">
        <div className="p-8 md:p-10">
          <img src="/brand/flowingo-horizontal.svg" alt="Flowingo" className="h-7 w-auto" />
          <h1 className="mt-10 text-h1 font-medium leading-tight tracking-[-0.02em] text-ink">Sign in</h1>
          <p className="mt-2 text-body text-muted-foreground">Flowingo is invite-only. Use the Google account your invite was sent to</p>
          {msg && <p className="mt-4 rounded-xl bg-bad/10 px-3 py-2 text-ui text-bad">{msg}</p>}
          <button type="button" onClick={google} disabled={!cfg?.auth}
            className="mt-7 flex h-11 w-full items-center justify-center gap-2.5 rounded-xl border border-line-strong bg-white text-body font-medium shadow-xs transition-[box-shadow,transform] hover:shadow-sm active:scale-[.98] disabled:opacity-50">
            <svg viewBox="0 0 24 24" className="size-4" aria-hidden><path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.4h6.5a5.6 5.6 0 0 1-2.4 3.7v3h3.9c2.3-2.1 3.5-5.2 3.5-8.8z"/><path fill="#34A853" d="M12 24c3.2 0 6-1.1 7.9-2.9l-3.9-3c-1.1.7-2.4 1.2-4 1.2-3.1 0-5.7-2.1-6.6-4.9h-4v3.1A12 12 0 0 0 12 24z"/><path fill="#FBBC05" d="M5.4 14.4a7.2 7.2 0 0 1 0-4.7V6.6h-4a12 12 0 0 0 0 10.9l4-3.1z"/><path fill="#EA4335" d="M12 4.8c1.7 0 3.3.6 4.5 1.8l3.4-3.4A12 12 0 0 0 1.4 6.6l4 3.1C6.3 6.9 8.9 4.8 12 4.8z"/></svg>
            Continue with Google
          </button>
          <button type="button" onClick={() => setShowKey(!showKey)} className="mt-4 w-full text-center text-ui text-muted-foreground hover:text-ink">{showKey ? "Hide" : "Use a dashboard key instead"}</button>
          {showKey && (
            <form action="/api/login" method="get" className="mt-3 flex gap-2">
              <input name="key" type="password" required autoComplete="current-password" aria-label="Dashboard key" placeholder="Dashboard key" className={field} />
              <button type="submit" className={btn.dark}>Go</button>
            </form>
          )}
        </div>
        {/* The one cobalt surface: what Flowingo does, shown as the thing itself (a comment turning into a DM). */}
        <div aria-hidden className="cobalt-hero hidden flex-col justify-between p-8 md:flex">
          <ul className="space-y-2.5 text-ui">
            {[
              { me: false, t: <>Commented <span className="font-medium">&quot;recipe&quot;</span> on your reel</> },
              { me: true, t: <>Here is the full masala chai recipe<span className="mt-2 block rounded-lg bg-white/15 px-3 py-1.5 text-center text-caption font-medium shadow-[inset_0_0_0_1px_rgb(255_255_255/.25)]">Open recipe</span></> },
              { me: false, t: <>name@email.com</> },
            ].map((b, i) => (
              <motion.li key={i} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.35 + i * 0.18, duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
                className={b.me ? "ml-auto w-fit max-w-[85%] rounded-[20px] rounded-br-md bg-white/15 px-3.5 py-2.5 text-white" : "w-fit max-w-[85%] rounded-[20px] rounded-bl-md bg-white px-3.5 py-2.5 text-ink"}>
                {b.t}
              </motion.li>
            ))}
          </ul>
          <p className="mt-10 text-body text-white/80">Insights, planning, competitors, creators and comment-to-DM for your Instagram, in one place</p>
        </div>
      </motion.div>
    </div>
  );
}
