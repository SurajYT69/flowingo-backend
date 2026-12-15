"use client";

import { useReduce } from "@/components/motion/useReduce";
import dynamic from "next/dynamic";
import { useEffect, useRef, useState, type ComponentType } from "react";
import { useInView } from "motion/react";
import type { LottieHandle, LottieLightProps } from "lottie-react";
import search from "@/public/lottie/search.json";
import risk from "@/public/lottie/risk.json";
import rupee from "@/public/lottie/rupee.json";

// lottie-web touches `document` on import, so keep it off the server. Light build: our files use no expressions.
const Lottie = dynamic(() => import("lottie-react").then((m) => m.LottieLight as ComponentType<LottieLightProps>), {
  ssr: false,
});

const DATA = { search, risk, rupee } as const;

/** One of the 3 feature illustrations. Plays once on view; reduced motion shows the final frame. */
export function FeatureLottie({ name, className = "" }: { name: keyof typeof DATA; className?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const anim = useRef<LottieHandle>(null);
  const inView = useInView(box, { once: true, margin: "-100px" });
  const reduce = useReduce();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const a = anim.current;
    if (!ready || !a) return;
    if (reduce) a.seek({ frame: DATA[name].op - 1 });
    else if (inView) a.play();
  }, [ready, inView, reduce, name]);

  return (
    <div ref={box} aria-hidden className={`size-[72px] shrink-0 ${className}`}>
      <Lottie
        lottieRef={anim}
        src={DATA[name]}
        loop={false}
        autoplay={false}
        subscriptions={{ ready: () => setReady(true) }}
        className="size-full"
      />
    </div>
  );
}
