"use client";

import type { ReactNode } from "react";
import { Reveal } from "@/components/motion/Reveal";
import { useTilt } from "./useTilt";

/**
 * Bento panel: clip-path reveal + tilt. Reveal's negative insets keep the shadow and tilted edges uncut.
 */
export function FeatureCard({
  children,
  delay = 0,
  className = "",
  cardClassName = "",
}: {
  children: ReactNode;
  delay?: number;
  className?: string;
  cardClassName?: string;
}) {
  const ref = useTilt<HTMLElement>();
  return (
    <Reveal delay={delay} className={className}>
      <article
        ref={ref}
        className={`flex h-full flex-col rounded-[16px] bg-white p-6 shadow-[var(--shadow-card)] sm:p-7 ${cardClassName}`}
      >
        {children}
      </article>
    </Reveal>
  );
}
