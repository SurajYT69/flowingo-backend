import { Suspense } from "react";
import { ListsView } from "./lists-view";
export const metadata = { title: "Shortlists" };
export default function Page() { return <Suspense fallback={null}><ListsView /></Suspense>; }
