"use client";
/* The last net: the whole app failed to start. Plain styles only, because nothing else may have loaded. */
export default function AppError({ reset }: { error: Error; reset: () => void }) {
  const b = { font: "500 17px/1 system-ui, sans-serif", height: 52, padding: "0 20px", borderRadius: 12, cursor: "pointer" } as const;
  return (
    <html lang="en-IN">
      <body style={{ margin: 0, minHeight: "100dvh", display: "grid", placeItems: "center", background: "#F7F8FC", color: "#0F1426", font: "400 17px/1.5 system-ui, sans-serif" }}>
        <main style={{ maxWidth: 420, padding: 24 }}>
          <img src="/brand/flowingo-horizontal.svg" alt="Flowingo" height={26} />
          <h1 style={{ font: "600 28px/34px system-ui, sans-serif", letterSpacing: "-.02em", margin: "32px 0 8px" }}>Flowingo did not open</h1>
          <p style={{ margin: "0 0 24px", color: "#535B73" }}>What you saved before is safe. Try again, or come back in a few minutes</p>
          <button type="button" onClick={reset} style={{ ...b, border: 0, background: "#1B36D1", color: "#fff" }}>Try again</button>
        </main>
      </body>
    </html>
  );
}
