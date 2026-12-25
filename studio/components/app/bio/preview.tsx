"use client";
/* The real page, drawn by the server from the unsaved changes, so what you see is what visitors get. */
import { useEffect, useState } from "react";
import type { Editor } from "./draft";
import { call } from "@/lib/api";
import { plainError } from "@/lib/errors";
import { cn } from "@/lib/utils";

/** `plain`: without the frame of a phone, for people who hold one. */
export function Preview({ ed, ig, demo, startPhoto, plain, className }: { ed: Editor; ig?: string; demo: boolean; startPhoto: string | null; plain?: boolean; className?: string }) {
  const [html, setHtml] = useState(""), [err, setErr] = useState("");
  const { photo, ...page } = ed.f.page, changed = photo !== ed.base.page.photo;
  const body = JSON.stringify({ ig, sample: demo, ...page, ...(changed ? { photo } : startPhoto ? { photo: startPhoto } : {}), links: ed.f.links });
  useEffect(() => {
    let on = true;
    const t = setTimeout(() => call<{ html: string }>("/api/bio/preview", { method: "POST", body: JSON.parse(body) }).then((r) => { if (on) { setHtml(r.html); setErr(""); } }, (e) => { if (on) setErr(plainError(e)); }), 350);
    return () => { on = false; clearTimeout(t); };
  }, [body]);
  return (
    <aside aria-label="Your page as visitors see it" className={cn(plain ? "h-full" : "[--s:.7] xl:[--s:1]", className)}>
      <div className={plain ? "h-full" : "mx-auto h-[540px] w-[268px] overflow-hidden rounded-[34px] border-8 border-ink bg-page xl:h-[min(700px,calc(100dvh-140px))] xl:w-[380px] xl:rounded-[44px] xl:border-10"}>
        {html ? <iframe title="Your page as visitors see it" sandbox="" srcDoc={html} tabIndex={plain ? 0 : -1} className={plain ? "size-full" : "origin-top-left scale-(--s) [height:calc(100%/var(--s))] w-[360px]"} /> : !err && <div role="status" aria-label="Drawing your page" className="space-y-3 p-5"><div className="size-16 rounded-full bg-soft" /><div className="h-6 w-2/3 rounded bg-soft" /><div className="h-13 rounded-xl bg-soft" /><div className="h-13 rounded-xl bg-soft" /><div className="h-13 rounded-xl bg-soft" /></div>}
        {err && !html && <p role="alert" className="p-6 text-body text-muted-foreground">We could not draw your page. {err} Your changes are kept.</p>}
      </div>
      {err && html && <p role="alert" className="mt-2 text-center text-ui text-warn">This picture is not up to date. {err}</p>}
    </aside>
  );
}
