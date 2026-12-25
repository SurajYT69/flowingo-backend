"use client";
/* A screen broke. The menu stays, and the customer reads whose app this is and what to do. */
import Link from "next/link";
import { useEffect } from "react";
import { LifeBuoy } from "lucide-react";
import { btn, Empty } from "@/components/ui/kit";

export default function ScreenError({ error, reset }: { error: Error; reset: () => void }) {
  useEffect(() => { console.error(error); }, [error]);
  return (
    <Empty title="This screen did not open" icon={LifeBuoy} action={<>
      <button type="button" className={btn.primary} onClick={reset}>Try again</button>
      <Link href="/" className={btn.secondary}>Go to Home</Link>
    </>}>Something went wrong in Flowingo. What you saved before is safe</Empty>
  );
}
