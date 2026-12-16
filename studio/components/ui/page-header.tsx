export function PageHeader({ title, sub, children }: { title: React.ReactNode; sub?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <header className="mb-7 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 className="font-display text-[32px] font-semibold leading-[38px] tracking-[-0.035em] text-ink">{title}</h1>
        {sub && <p className="mt-1.5 max-w-[62ch] text-[14px] text-muted-foreground">{sub}</p>}
      </div>
      {children && <div className="flex items-center gap-2">{children}</div>}
    </header>
  );
}

export function Stat({ label, value, hint, muted }: { label: string; value: React.ReactNode; hint?: React.ReactNode; muted?: boolean }) {
  return (
    <div className="min-w-0">
      <div className="text-[12px] text-muted-foreground">{label}</div>
      <div className={"mt-1 text-[22px] font-semibold leading-7 tracking-[-0.02em] tnum " + (muted ? "text-faint" : "text-ink")}>{value}</div>
      {hint && <div className="mt-0.5 text-[12px] text-muted-foreground tnum">{hint}</div>}
    </div>
  );
}
