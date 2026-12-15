// The logo is always the untouched file from logo/final (copied to public/brand). Never recoloured or redrawn.
export function Logo({ className = "h-[22px] w-auto" }: { className?: string }) {
  return <img src="/brand/flowingo-horizontal.svg" alt="Flowingo" className={className} width={835} height={256} />;
}
