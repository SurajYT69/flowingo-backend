import { Suspense } from "react";
import { ResultsView } from "./results-view";

export const metadata = { title: "Results" };

export default function Page() { return <Suspense fallback={null}><ResultsView /></Suspense>; }
