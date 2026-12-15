"use client";

import { useReduce } from "@/components/motion/useReduce";
import { useActionState, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { joinWaitlist, type WaitlistState } from "@/app/actions/waitlist";

const ROLES = [
  { value: "brand", label: "Brand" },
  { value: "agency", label: "Agency" },
  { value: "creator", label: "Creator" },
];

export function Waitlist() {
  const [state, action, pending] = useActionState<WaitlistState, FormData>(joinWaitlist, null);
  // Controlled so values survive React's post-action form reset when there are errors.
  const [contact, setContact] = useState("");
  const [role, setRole] = useState("");
  const errors = state && !state.ok ? state.errors : {};
  const done = state?.ok === true;
  const errorCount = Object.keys(errors).length;
  const contactRef = useRef<HTMLInputElement>(null);
  const firstRoleRef = useRef<HTMLInputElement>(null);

  // New result object per submit, so this runs after every failed submit: focus the first invalid field.
  useEffect(() => {
    if (!state || state.ok) return;
    (state.errors.contact ? contactRef : firstRoleRef).current?.focus();
  }, [state]);

  return (
    <section id="waitlist" className="section-y relative overflow-hidden bg-lilac">
      <div aria-hidden className="absolute -right-24 -bottom-28 size-[340px] rounded-full bg-sun opacity-55" />
      <div className="container-x relative">
        <div className="grid gap-10 rounded-[24px] bg-white p-[clamp(24px,5vw,56px)] shadow-[var(--shadow-card)] min-[900px]:grid-cols-[1fr_1.1fr] min-[900px]:items-center">
          <div>
            <h2 className="text-[clamp(40px,5.5vw,72px)] leading-[1] font-black tracking-[-0.03em]">Be first in the door</h2>
            <p className="mt-4 max-w-[40ch] text-[clamp(17px,1.4vw,20px)] leading-[1.55] text-muted">
              Flowingo is in early access. Join the waitlist and we&apos;ll let you in as spots open.
            </p>
          </div>

          <div>
            <p aria-live="polite" role="status" className="sr-only">
              {/* Empty while pending, so a repeated error is a fresh change and gets announced again. */}
              {pending ? "" : done ? "You're on the list." : errorCount ? `Please fix ${errorCount === 1 ? "the highlighted field" : `${errorCount} highlighted fields`}.` : ""}
            </p>
            <AnimatePresence mode="wait" initial={false}>
              {done ? (
                <Success key="done" />
              ) : (
                <motion.form
                  key="form"
                  action={action}
                  noValidate
                  className="grid gap-6"
                  exit={{ opacity: 0, transition: { duration: 0.15 } }}
                >
                  <div>
                    <label htmlFor="wl-contact" className="block text-[15px] font-bold">
                      Email or Instagram handle
                    </label>
                    <input
                      ref={contactRef}
                      id="wl-contact"
                      name="contact"
                      type="text"
                      inputMode="email"
                      autoComplete="email"
                      autoCapitalize="none"
                      spellCheck={false}
                      value={contact}
                      onChange={(e) => setContact(e.target.value)}
                      placeholder="name@brand.in or @yourbrand"
                      aria-invalid={!!errors.contact}
                      aria-describedby={errors.contact ? "wl-contact-error" : undefined}
                      className="mt-2 block min-h-12 w-full rounded-[12px] bg-white px-4 text-[17px] shadow-[inset_0_0_0_2px_var(--color-line)] transition-shadow duration-200 placeholder:text-muted aria-invalid:shadow-[inset_0_0_0_2px_var(--color-danger)] focus-visible:outline-offset-2"
                    />
                    {errors.contact && (
                      <p id="wl-contact-error" className="mt-2 text-sm text-danger">
                        {errors.contact}
                      </p>
                    )}
                  </div>

                  <fieldset aria-describedby={errors.role ? "wl-role-error" : undefined}>
                    <legend className="text-[15px] font-bold">I&apos;m joining as</legend>
                    <div className="mt-2 grid grid-cols-3 gap-1 rounded-full bg-lilac p-1">
                      {ROLES.map((r, i) => (
                        <label
                          key={r.value}
                          className="flex min-h-11 cursor-pointer items-center justify-center rounded-full text-[15px] font-bold transition-[transform,background-color,color] duration-150 ease-[var(--ease-out)] active:scale-[0.97] has-checked:bg-ink has-checked:text-white has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-violet"
                        >
                          <input
                            ref={i === 0 ? firstRoleRef : undefined}
                            type="radio"
                            name="role"
                            value={r.value}
                            checked={role === r.value}
                            onChange={() => setRole(r.value)}
                            className="sr-only"
                          />
                          {r.label}
                        </label>
                      ))}
                    </div>
                    {errors.role && (
                      <p id="wl-role-error" className="mt-2 text-sm text-danger">
                        {errors.role}
                      </p>
                    )}
                  </fieldset>

                  {/* Honeypot: hidden from people and assistive tech, bots fill it. */}
                  <div aria-hidden className="absolute -left-[9999px] h-px w-px overflow-hidden">
                    <label htmlFor="wl-company-site">Company site</label>
                    <input id="wl-company-site" name="company_site" type="text" tabIndex={-1} autoComplete="off" defaultValue="" />
                  </div>

                  <button type="submit" disabled={pending} aria-disabled={pending} className="btn btn-primary w-full sm:w-auto sm:justify-self-start">
                    <span className="grid">
                      {(["Join the waitlist", "Joining…"] as const).map((label, i) => (
                        <span
                          key={label}
                          aria-hidden={(i === 1) !== pending}
                          className="col-start-1 row-start-1 [transition:opacity_200ms_var(--ease-out),filter_200ms_var(--ease-out)]"
                          style={(i === 1) === pending ? { opacity: 1, filter: "blur(0)" } : { opacity: 0, filter: "blur(2px)" }}
                        >
                          {label}
                        </span>
                      ))}
                    </span>
                  </button>
                </motion.form>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>
    </section>
  );
}

/** Success sticker. Takes focus on mount so keyboard and screen-reader users land on the result. */
function Success() {
  const reduce = useReduce();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => ref.current?.focus(), []);
  return (
    <motion.div
      ref={ref}
      tabIndex={-1}
      className="flex min-h-[260px] flex-col items-start justify-center gap-4 outline-none"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.2 }}
    >
      <motion.p
        className="rounded-[16px] bg-sun px-5 py-3 font-display text-[clamp(26px,3vw,34px)] font-bold text-ink italic shadow-[var(--shadow-pop)]"
        style={{ rotate: -3 }}
        initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.95, rotate: -8 }}
        animate={{ opacity: 1, scale: 1, rotate: -3 }}
        transition={reduce ? { duration: 0.2 } : { type: "spring", duration: 0.5, bounce: 0.25 }}
      >
        You&apos;re on the list!
      </motion.p>
      {/* TODO: restore "We'll reach out…" once the Supabase waitlist is live */}
      <p className="text-[17px] text-muted">This is a preview, so nothing was saved yet. Sign-ups open soon.</p>
    </motion.div>
  );
}
