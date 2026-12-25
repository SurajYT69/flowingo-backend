"use client";
/* Sign in. Google sends the person back here with the sign-in behind the # of the address. The server turns it into cookies this page itself cannot read,
   and renews them, so nobody is signed out in the middle of their work. The access key is the way in without Google. */
import { useEffect, useRef, useState } from "react";
import { TriangleAlert } from "lucide-react";
import { motion } from "motion/react";
import { Logo } from "@/components/brand/logo";
import { btn, field } from "@/components/ui/kit";
import { ApiError, call } from "@/lib/api";
import { plainError } from "@/lib/errors";
import { cn } from "@/lib/utils";

interface Tokens { access_token: string; refresh_token: string; expires_in: number }
interface Note { text: string; bad?: boolean; again?: Tokens }

/** What Google or the server wrote into the address, in words. Never the original text: it can hold codes. */
const failed = (text: string): Note => ({ bad: true, text: /denied|cancel/i.test(text) ? "You left the Google sign-in before it was finished" : "Google could not sign you in. Try again" });

export default function Login() {
  const [note, setNote] = useState<Note | null>(null);
  const [busy, setBusy] = useState<"" | "google" | "session">("");
  const [other, setOther] = useState(false);
  const arrived = useRef(false);

  const finish = async (tokens: Tokens) => {
    setNote(null);
    setBusy("session");
    try { await call("/api/auth/session", { method: "POST", body: tokens }); location.replace("/"); }
    catch (e) {
      const refused = e instanceof ApiError && e.status < 500; // these tokens are no good any more: only a new sign-in helps
      setBusy("");
      setNote(refused ? failed("") : { bad: true, text: "We could not check your sign-in just now", again: tokens });
    }
  };

  useEffect(() => {
    if (arrived.current) return;
    arrived.current = true;
    const h = new URLSearchParams(location.hash.slice(1)), access_token = h.get("access_token"), error = h.get("error_description") || h.get("error");
    if (location.hash) window.history.replaceState(null, "", location.pathname); // nobody should find a sign-in in the address or the history
    void Promise.resolve().then(() => {
      if (access_token) return finish({ access_token, refresh_token: h.get("refresh_token") || "", expires_in: Number(h.get("expires_in")) || 3600 });
      if (error && /key/i.test(error)) { setOther(true); setNote({ bad: true, text: "That access key is not right" }); }
      else if (error) setNote(failed(error));
      // This browser still knows the person, and signing out would have cleared that: their time was over.
      else if (localStorage.getItem("fg_c_me")) setNote({ text: "You were signed out. Sign in to go on" });
    });
  }, []);

  // Going back from Google shows this page as it was left: the button must work again.
  useEffect(() => {
    const back = (e: PageTransitionEvent) => { if (e.persisted) setBusy(""); };
    window.addEventListener("pageshow", back);
    return () => window.removeEventListener("pageshow", back);
  }, []);

  const google = async () => {
    setNote(null);
    setBusy("google");
    try {
      const { supabase_url } = await call<{ supabase_url?: string }>("/api/public/config");
      if (!supabase_url) { setBusy(""); setOther(true); return setNote({ bad: true, text: "Google sign-in is not set up here. Use your access key" }); }
      const to = new URL("/auth/v1/authorize", supabase_url);
      to.search = new URLSearchParams({ provider: "google", redirect_to: location.origin + "/login/" }).toString();
      location.href = to.href;
    } catch (e) { setBusy(""); setNote({ bad: true, text: plainError(e) }); }
  };

  return (
    <div className="min-h-dvh bg-page md:grid md:place-items-center md:p-10">
      <div className="flex min-h-dvh flex-col px-6 pb-5 pt-[14dvh] md:grid md:min-h-0 md:w-full md:max-w-[960px] md:grid-cols-2 md:overflow-hidden md:rounded-3xl md:bg-card md:p-0 md:shadow-lg">
        <div className="flex flex-1 flex-col md:p-10">
          <Logo className="-ml-2 h-10 w-auto self-start" />
          <h1 className="mt-8 text-h1 font-semibold text-ink">Run your Instagram from one place</h1>
          <p className="mt-2.5 text-body text-muted-foreground">Answer messages, plan posts and see what is working</p>
          <div className="mt-7 rounded-2xl border border-line bg-card p-4 md:rounded-none md:border-0 md:bg-transparent md:p-0">
            {note && (
              <div role={note.bad ? "alert" : "status"} className={cn("mb-4 rounded-xl px-3.5 py-3 text-ui text-ink", note.bad ? "bg-bad/8" : "bg-soft")}>
                <p className="flex gap-2.5">{note.bad && <TriangleAlert className="size-5 shrink-0 text-bad" strokeWidth={1.75} aria-hidden />}{note.text}</p>
                {note.again && <button type="button" onClick={() => finish(note.again!)} className={cn(btn.secondary, "mt-3 w-full")}>Try again</button>}
              </div>
            )}
            <button type="button" onClick={google} disabled={!!busy} className={cn(btn.secondary, "h-13 w-full gap-3 text-lead md:h-13")}>
              <svg viewBox="0 0 24 24" aria-hidden><path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.4h6.5a5.6 5.6 0 0 1-2.4 3.7v3h3.9c2.3-2.1 3.5-5.2 3.5-8.8z" /><path fill="#34A853" d="M12 24c3.2 0 6-1.1 7.9-2.9l-3.9-3c-1.1.7-2.4 1.2-4 1.2-3.1 0-5.7-2.1-6.6-4.9h-4v3.1A12 12 0 0 0 12 24z" /><path fill="#FBBC05" d="M5.4 14.4a7.2 7.2 0 0 1 0-4.7V6.6h-4a12 12 0 0 0 0 10.9l4-3.1z" /><path fill="#EA4335" d="M12 4.8c1.7 0 3.3.6 4.5 1.8l3.4-3.4A12 12 0 0 0 1.4 6.6l4 3.1C6.3 6.9 8.9 4.8 12 4.8z" /></svg>
              {busy === "google" ? "Opening Google" : busy === "session" ? "Signing you in" : "Continue with Google"}
            </button>
            <p className="mt-3.5 text-ui text-muted-foreground">Flowingo is by invite for now. Use the Google account your invite was sent to</p>
          </div>
          <p className="mt-3 text-center text-ui text-muted-foreground md:text-left">No invite yet? <a href="mailto:flowingo.in@gmail.com?subject=Invite%20to%20Flowingo" className="inline-flex h-11 items-center font-medium text-brand underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring">Ask for one</a></p>
          <div className="mt-auto pt-6">
            {other && (
              <form action="/api/login" method="get" className="mb-2 flex items-end gap-2.5">
                <label className="min-w-0 flex-1 text-ui font-medium text-ink-2">Access key<input name="key" type="password" required autoFocus autoComplete="current-password" className={cn(field, "mt-1.5")} /></label>
                <button type="submit" className={cn(btn.secondary, btn.tall)}>Sign in</button>
              </form>
            )}
            <button type="button" aria-expanded={other} onClick={() => setOther(!other)} className="h-11 w-full rounded-lg text-center text-ui text-muted-foreground outline-none hover:text-ink focus-visible:ring-2 focus-visible:ring-ring md:w-auto">{other ? "Hide the access key" : "Other ways to sign in"}</button>
          </div>
        </div>
        {/* The one blue surface: what Flowingo does, shown as the thing itself (a comment that gets its answer). */}
        <div aria-hidden className="cobalt-hero hidden flex-col justify-between p-8 md:flex lg:p-10">
          <ul className="space-y-2.5 text-ui">
            {[
              { me: false, t: "Commented “recipe” on your reel" },
              { me: true, t: <>Here is the full masala chai recipe<span className="mt-2 block rounded-lg bg-white/15 px-3 py-1.5 text-center text-caption font-medium shadow-[inset_0_0_0_1px_rgb(255_255_255/.25)]">Open recipe</span></> },
              { me: false, t: "Loved it. Do you also do gift boxes?" },
            ].map((b, i) => (
              <motion.li key={i} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.25 + i * 0.18, duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
                className={b.me ? "ml-auto w-fit max-w-[85%] rounded-[20px] rounded-br-md bg-white/15 px-3.5 py-2.5 text-white" : "w-fit max-w-[85%] rounded-[20px] rounded-bl-md bg-white px-3.5 py-2.5 text-ink"}>
                {b.t}
              </motion.li>
            ))}
          </ul>
          <p className="mt-10 text-lead text-white/85">Someone comments, and your answer goes out by itself. You see who still waits for you</p>
        </div>
      </div>
    </div>
  );
}
