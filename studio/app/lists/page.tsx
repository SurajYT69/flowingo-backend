import { Suspense } from "react";
import { SavedView } from "./lists-view";
export const metadata = { title: "Saved creators" };
export default function Page() { return <Suspense fallback={null}><SavedView /></Suspense>; }
