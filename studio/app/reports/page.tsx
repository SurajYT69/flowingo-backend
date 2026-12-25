import { Suspense } from "react";
import { ReportsView } from "./reports-view";
export const metadata = { title: "Monthly report" };
export default function Page() { return <Suspense fallback={null}><ReportsView /></Suspense>; }
