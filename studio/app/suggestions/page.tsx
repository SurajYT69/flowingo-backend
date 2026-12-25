"use client";
import { redirect } from "next/navigation";

/** Suggestions are a panel in Find now ("Like the ones you saved"). The old address still opens it. */
export default function Page() { redirect("/discover/?like=1"); }
