import { Suspense } from "react";
import { SavedView } from "../lists/lists-view";
export const metadata = { title: "Saved creators by stage" };
/** The old Pipeline address: the same people as /lists/, sorted by where it stands. */
export default function Page() { return <Suspense fallback={null}><SavedView sorted="stage" /></Suspense>; }
