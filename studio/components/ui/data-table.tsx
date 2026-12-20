"use client";
import { useMemo, useState } from "react";
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Search, X } from "lucide-react";
import { btn } from "@/components/ui/kit";
import { cn } from "@/lib/utils";

export interface Column<T> {
  key: string;
  header: React.ReactNode;
  cell: (row: T) => React.ReactNode;
  sort?: (row: T) => number | string | null | undefined;   // makes the header clickable
  align?: "left" | "right";
  hide?: "sm" | "md" | "lg";                                // hidden below this width
  className?: string;
  info?: string;                                            // header tooltip text
}

interface Props<T> {
  rows: T[];
  rowKey: (row: T) => string | number;
  columns: Column<T>[];
  title?: React.ReactNode;
  toolbar?: React.ReactNode;                                // right side of the toolbar (filters, export)
  search?: (row: T) => string;                              // enables the search box
  searchPlaceholder?: string;
  defaultSort?: { key: string; dir: "asc" | "desc" };
  pageSize?: number;
  loading?: boolean;
  empty?: React.ReactNode;
  onRowClick?: (row: T) => void;
  selectable?: boolean;
  bulk?: (selected: T[], clear: () => void) => React.ReactNode;
  className?: string;
}

const HIDE = { sm: "hidden sm:table-cell", md: "hidden md:table-cell", lg: "hidden lg:table-cell" };

/** The one table: search, sort, pages, row select with bulk actions, skeleton while loading. */
export function DataTable<T>({ rows, rowKey, columns, title, toolbar, search, searchPlaceholder = "Search", defaultSort, pageSize = 25, loading, empty, onRowClick, selectable, bulk, className }: Props<T>) {
  const [q, setQ] = useState("");
  const [sort, setSort] = useState(defaultSort);
  const [page, setPage] = useState(0);
  const [sel, setSel] = useState<Set<string | number>>(new Set());

  const view = useMemo(() => {
    let out = rows;
    const needle = q.trim().toLowerCase();
    if (needle && search) out = out.filter((r) => search(r).toLowerCase().includes(needle));
    const col = sort && columns.find((c) => c.key === sort.key);
    if (col?.sort) {
      const f = col.sort, d = sort!.dir === "asc" ? 1 : -1;
      out = [...out].sort((a, b) => {
        const x = f(a), y = f(b);
        if (x == null && y == null) return 0;
        if (x == null) return 1;            // blanks always last
        if (y == null) return -1;
        return (typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y))) * d;
      });
    }
    return out;
  }, [rows, q, search, sort, columns]);

  const pages = Math.max(1, Math.ceil(view.length / pageSize));
  const p = Math.min(page, pages - 1);
  const shown = view.slice(p * pageSize, p * pageSize + pageSize);
  const picked = rows.filter((r) => sel.has(rowKey(r)));
  const allOn = shown.length > 0 && shown.every((r) => sel.has(rowKey(r)));
  const toggle = (k: string | number) => setSel((s) => { const n = new Set(s); if (n.has(k)) n.delete(k); else n.add(k); return n; });
  const clickSort = (c: Column<T>) => {
    if (!c.sort) return;
    setSort((s) => (s?.key === c.key ? { key: c.key, dir: s.dir === "desc" ? "asc" : "desc" } : { key: c.key, dir: "desc" }));
    setPage(0);
  };
  const cols = columns.length + (selectable ? 1 : 0);

  return (
    <section className={cn("card-surface overflow-hidden", className)}>
      {(title || search || toolbar) && (
        <div className="flex flex-wrap items-center gap-2 px-4 pt-4 md:px-5">
          {title && <h2 className="mr-auto text-ui font-medium text-ink-2">{title} <span className="font-normal text-muted-foreground tnum">· {view.length}</span></h2>}
          {search && (
            <label className={cn("relative flex h-9 items-center", !title && "mr-auto")}>
              <Search className="pointer-events-none absolute left-2.5 size-4 text-faint" />
              <input value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }} placeholder={searchPlaceholder} aria-label={searchPlaceholder}
                className="h-9 w-56 rounded-md border border-line-strong bg-white pl-8 pr-7 text-ui outline-none transition-[border-color,box-shadow] placeholder:text-faint focus:border-brand/60 focus:shadow-[0_0_0_3px_rgb(27_54_209/.12)]" />
              {q && <button type="button" aria-label="Clear search" onClick={() => setQ("")} className="absolute right-2 text-faint hover:text-ink"><X className="size-3.5" /></button>}
            </label>
          )}
          {toolbar}
        </div>
      )}

      {selectable && picked.length > 0 && bulk && (
        <div className="mx-4 mt-3 flex flex-wrap items-center gap-2 rounded-lg bg-ink px-3 py-2 text-ui text-white md:mx-5">
          <span className="font-medium tnum">{picked.length} selected</span>
          <div className="ml-auto flex flex-wrap items-center gap-1.5">{bulk(picked, () => setSel(new Set()))}</div>
          <button type="button" className="text-white/70 hover:text-white" aria-label="Clear selection" onClick={() => setSel(new Set())}><X className="size-4" /></button>
        </div>
      )}

      <div className="mt-3 overflow-x-auto">
        <table className="w-full text-ui tnum">
          <thead className="sticky top-0 z-[1] bg-white">
            <tr className="border-y border-line text-left text-caption text-muted-foreground">
              {selectable && (
                <th className="w-10 pl-4 md:pl-5">
                  <input type="checkbox" aria-label="Select all on this page" checked={allOn} className="size-4 accent-[var(--brand)]"
                    onChange={() => setSel((s) => { const n = new Set(s); shown.forEach((r) => (allOn ? n.delete(rowKey(r)) : n.add(rowKey(r)))); return n; })} />
                </th>
              )}
              {columns.map((c) => {
                const on = sort?.key === c.key;
                return (
                  <th key={c.key} scope="col" title={c.info} aria-sort={on ? (sort!.dir === "asc" ? "ascending" : "descending") : undefined}
                    className={cn("whitespace-nowrap px-3 py-2.5 font-normal first:pl-4 last:pr-4 md:first:pl-5 md:last:pr-5", c.align === "right" && "text-right", c.hide && HIDE[c.hide], selectable && "first:pl-3")}>
                    {c.sort ? (
                      <button type="button" onClick={() => clickSort(c)} className={cn("inline-flex items-center gap-1 hover:text-ink", on && "font-medium text-ink")}>
                        {c.header}{on ? (sort!.dir === "asc" ? <ArrowUp className="size-3" /> : <ArrowDown className="size-3" />) : null}
                      </button>
                    ) : c.header}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {loading && !rows.length && Array.from({ length: 6 }, (_, i) => (
              <tr key={i} className="border-b border-line last:border-0">
                <td colSpan={cols} className="px-4 py-3 md:px-5"><div className="h-5 animate-pulse rounded-md bg-surface-2" style={{ width: `${88 - i * 7}%` }} /></td>
              </tr>
            ))}
            {shown.map((r) => {
              const k = rowKey(r);
              return (
                <tr key={k} onClick={onRowClick ? () => onRowClick(r) : undefined}
                  className={cn("border-b border-line transition-colors last:border-0 hover:bg-surface-2/60", onRowClick && "cursor-pointer", sel.has(k) && "bg-brand-soft/50")}>
                  {selectable && (
                    <td className="w-10 pl-4 md:pl-5" onClick={(e) => e.stopPropagation()}>
                      <input type="checkbox" aria-label="Select row" checked={sel.has(k)} onChange={() => toggle(k)} className="size-4 accent-[var(--brand)]" />
                    </td>
                  )}
                  {columns.map((c) => (
                    <td key={c.key} className={cn("px-3 py-2.5 first:pl-4 last:pr-4 md:first:pl-5 md:last:pr-5", c.align === "right" && "text-right", c.hide && HIDE[c.hide], selectable && "first:pl-3", c.className)}>{c.cell(r)}</td>
                  ))}
                </tr>
              );
            })}
            {!loading && !view.length && (
              <tr><td colSpan={cols} className="px-5 py-12 text-center text-muted-foreground">{q ? <>Nothing matches “{q}”. <button type="button" className="font-medium text-brand-ink hover:underline" onClick={() => setQ("")}>Clear search</button></> : empty || "Nothing here yet."}</td></tr>
            )}
          </tbody>
        </table>
      </div>

      {pages > 1 && (
        <div className="flex items-center justify-between border-t border-line px-4 py-2.5 text-caption text-muted-foreground md:px-5">
          <span className="tnum">{p * pageSize + 1}–{Math.min(view.length, (p + 1) * pageSize)} of {view.length}</span>
          <div className="flex items-center gap-1">
            <button type="button" className={btn.icon} aria-label="Previous page" disabled={p === 0} onClick={() => setPage(p - 1)}><ChevronLeft /></button>
            <span className="px-1 tnum">{p + 1} / {pages}</span>
            <button type="button" className={btn.icon} aria-label="Next page" disabled={p >= pages - 1} onClick={() => setPage(p + 1)}><ChevronRight /></button>
          </div>
        </div>
      )}
    </section>
  );
}
