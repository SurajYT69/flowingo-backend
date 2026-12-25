"use client";
import { useSearchParams } from "next/navigation";
import { CampaignList } from "@/components/app/creators/campaign-list";
import { CampaignPage } from "@/components/app/creators/campaign-page";

/** /campaigns/ is the list, /campaigns/?id= is one campaign. */
export function CampaignsView() {
  const id = Number(useSearchParams().get("id")) || null;
  return id ? <CampaignPage key={id} id={id} /> : <CampaignList />;
}
