import { Suspense } from "react";
import { CompetitorsView } from "./competitors-view";

export const metadata = { title: "Competitors" };

export default function Page() { return <Suspense fallback={null}><CompetitorsView /></Suspense>; }
