"use client";
import { redirect } from "next/navigation";

/** Adding creators is a panel in Find now. The old address still opens it. */
export default function Page() { redirect("/discover/?add=1"); }
