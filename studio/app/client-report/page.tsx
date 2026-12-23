import type { Metadata } from "next";
import { ClientReport } from "./client-report";
export const metadata: Metadata = { title: "Instagram report", robots: { index: false, follow: false }, referrer: "no-referrer" };
export default function Page() { return <ClientReport />; }
