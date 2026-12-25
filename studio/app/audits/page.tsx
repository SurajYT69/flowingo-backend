import { Suspense } from "react";
import { AuditsView } from "./audits-view";
export const metadata = { title: "Profile check" };
export default function Page() { return <Suspense fallback={null}><AuditsView /></Suspense>; }
