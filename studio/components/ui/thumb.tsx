import { CircleDashed, Clapperboard, GalleryHorizontal, Image as Picture } from "lucide-react";
import { img } from "@/lib/api";
import { cn } from "@/lib/utils";

const ICON: Record<string, React.ElementType> = { reel: Clapperboard, video: Clapperboard, carousel: GalleryHorizontal, photo: Picture, image: Picture, story: CircleDashed };

/** A post's own picture, 4:5 like on Instagram: it stands for that post on every screen. Without a picture, the quiet sign of its type. Set the width with className (default 44 px). */
export function Thumb({ src, kind, className }: { src?: string | null; kind?: string | null; className?: string }) {
  const Icon = ICON[(kind || "").toLowerCase()] || Picture;
  return (
    <span aria-hidden className={cn("relative grid aspect-[4/5] w-11 shrink-0 place-items-center overflow-hidden rounded-lg bg-soft text-muted-foreground ring-1 ring-line", className)}>
      <Icon className="size-5" strokeWidth={1.75} />
      {src && <img src={src.startsWith("blob:") ? src : img(src) || undefined} alt="" loading="lazy" className="absolute inset-0 size-full object-cover" onError={(e) => { e.currentTarget.style.display = "none"; }} />}
    </span>
  );
}
