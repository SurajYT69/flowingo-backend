import { Suspense } from "react";
import { CampaignsView } from "./campaigns-view";
export const metadata = { title: "Campaigns" };
export default function Page() { return <Suspense fallback={null}><CampaignsView /></Suspense>; }
