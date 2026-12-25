import { Suspense } from "react";
import { FindView } from "./find-view";

export const metadata = { title: "Creators" };

// The search and the filters stand in the address, so the way back from a person leads to the same list.
export default function Page() { return <Suspense fallback={null}><FindView /></Suspense>; }
