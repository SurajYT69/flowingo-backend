import type { Metadata } from "next";
import { CreatorBriefPage } from "./creator-brief";
export const metadata: Metadata = { title: "Campaign brief", robots: { index: false, follow: false }, referrer: "no-referrer" };
export default function Page() { return <CreatorBriefPage />; }
