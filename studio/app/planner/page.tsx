import { Suspense } from "react";
import { PageSkeleton } from "@/components/shell/gate";
import { PlannerView } from "./planner-view";
export const metadata = { title: "Planner" };
export default function Page() { return <Suspense fallback={<PageSkeleton />}><PlannerView /></Suspense>; }
