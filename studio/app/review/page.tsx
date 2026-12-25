import type { Metadata } from "next";
import { Suspense } from "react";
import { ApproveView } from "./approve-view";
// The words people see when the link lands in WhatsApp. The address holds a key, so it is never passed on to other sites.
export const metadata: Metadata = { title: { absolute: "Posts for your OK" }, description: "See the posts, then say yes or ask for a change", robots: { index: false, follow: false }, referrer: "no-referrer" };
export default function Page() { return <Suspense fallback={<div className="min-h-dvh bg-background" />}><ApproveView /></Suspense>; }
