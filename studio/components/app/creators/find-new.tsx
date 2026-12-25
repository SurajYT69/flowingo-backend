"use client";
/* Somebody you do not know yet: type their @name and Flowingo gets their numbers from Instagram.
   A team can get a number of new creators each month, so what is left stands beside the button. */
import { useId, useState } from "react";
import { useRouter } from "next/navigation";
import { AtSign } from "lucide-react";
import { lookupProblem, noneLeft, pageOf, readName } from "@/components/app/creators/person-words";
import { btn, field } from "@/components/ui/kit";
import { useLookup } from "@/lib/queries";
import { useInfluencerUsage } from "@/lib/v2";
import { cn } from "@/lib/utils";

/** "38 of 300 new creators left this month". Null while it loads or when it failed: then nothing is said, never a zero. */
export function useLeft() {
  const u = useInfluencerUsage().data;
  return { left: u?.left ?? null, words: u ? `${u.left.toLocaleString("en-IN")} of ${u.limit.toLocaleString("en-IN")} new creators left this month` : null };
}
const KINDS = "Works for Business and Creator accounts";

/** Gets one person and opens their page. */
export function useGetPerson() {
  const router = useRouter(), look = useLookup(), { left, words } = useLeft();
  const [problem, setProblem] = useState("");
  const get = (name: string) => {
    setProblem("");
    look.mutate({ handles: [name] }, {
      onSuccess: ([r]) => { if (r?.ok) router.push(pageOf(r.handle)); else setProblem(lookupProblem(r?.message || "")); },
    });
  };
  return { get, busy: look.isPending, problem, forget: () => setProblem(""), none: left === 0, note: left === 0 ? noneLeft() : words ? `${KINDS}. ${words}` : KINDS };
}

/** The box with its button, for a team that knows nobody yet and inside the card below. */
export function NameForm({ focus, className }: { focus?: boolean; className?: string }) {
  const id = useId(), { get, busy, problem, forget, none, note } = useGetPerson();
  const [v, setV] = useState(""), [tried, setTried] = useState(false);
  const name = readName(v), wrong = problem || (tried && !name ? (v ? "An @name has only letters, numbers, dots and underscores" : "Type their @name first") : "");
  return (
    <form className={cn("text-left", className)} onSubmit={(e) => { e.preventDefault(); setTried(true); if (name) get(name); }}>
      <div className="flex flex-col gap-2.5 sm:flex-row">
        <label className="relative block min-w-0 flex-1"><span className="sr-only">Their @name on Instagram</span>
          <AtSign className="pointer-events-none absolute left-3.5 top-1/2 size-5 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <input className={cn(field, "pl-10.5")} value={v} onChange={(e) => { setV(e.target.value.replace(/^\s*@+/, "")); setTried(false); forget(); }} autoFocus={focus} disabled={none}
            placeholder="name" autoCapitalize="none" autoCorrect="off" autoComplete="off" spellCheck={false} enterKeyHint="go" aria-invalid={!!wrong} aria-describedby={id} /></label>
        <button type="submit" className={btn.primary} disabled={busy || none}>{busy ? "Asking Instagram" : "Get their numbers"}</button>
      </div>
      <p id={id} role={wrong ? "alert" : undefined} className={cn("mt-2 text-ui", wrong ? "text-bad" : "text-ink-2")}>{wrong || note}</p>
    </form>
  );
}

/** The card in the list. Closed it is one line of text; a tap opens the box right there. */
export function NewPerson({ className }: { className?: string }) {
  const [open, setOpen] = useState(false), { words } = useLeft();
  if (open) return <section className={cn("rounded-2xl bg-brand-soft p-4", className)}><h2 className="mb-2.5 text-lead font-medium text-ink">Type their @name</h2><NameForm focus /></section>;
  return (
    <button type="button" onClick={() => setOpen(true)} className={cn("flex w-full items-center gap-3 rounded-2xl bg-brand-soft px-4 py-3 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring", className)}>
      <AtSign className="size-5.5 shrink-0 text-brand" aria-hidden /><span className="min-w-0 flex-1"><span className="block text-lead font-medium text-ink">Not here? Type their @name</span><span className="block text-ui text-ink-2">We get their numbers{words && `. ${words}`}</span></span>
    </button>
  );
}

/** The name is known, from the search or from a link: only the button is missing. */
export function GetPerson({ name, className }: { name: string; className?: string }) {
  const { get, busy, problem, none, note } = useGetPerson();
  return (
    <section className={cn("flex flex-col gap-3 rounded-2xl bg-brand-soft p-4 sm:flex-row sm:items-center sm:gap-4", className)}>
      <AtSign className="hidden size-5.5 shrink-0 text-brand sm:block" aria-hidden />
      <div className="min-w-0 flex-1">
        <h2 className="text-lead font-medium text-ink [overflow-wrap:anywhere]">You do not know @{name} yet</h2>
        <p role={problem ? "alert" : undefined} className={cn("text-ui", problem ? "text-bad" : "text-ink-2")}>{problem || note}</p>
      </div>
      <button type="button" className={btn.primary} disabled={busy || none} onClick={() => get(name)}>{busy ? "Asking Instagram" : "Get their numbers"}</button>
    </section>
  );
}
