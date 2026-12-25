"use client";
/* The old "My account" page. Its numbers live on Results, so its address leads there. */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { btn, Empty } from "@/components/ui/kit";

export default function Account() {
  const router = useRouter();
  useEffect(() => { router.replace("/analytics/"); }, [router]);
  return <Empty title="Your numbers are on Results now" action={<Link href="/analytics/" className={btn.primary}>Open Results</Link>} />;
}
