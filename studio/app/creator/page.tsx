import { Suspense } from "react";
import { CreatorView } from "./creator-view";

export const metadata = { title: "Creator" };

// /creator/?u=handle. A query string (not /creators/[handle]) so any newly added creator works in the static export.
export default function Page() {
  return <Suspense fallback={null}><CreatorView /></Suspense>;
}
