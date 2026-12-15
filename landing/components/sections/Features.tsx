import { FileText, MessagesSquare, Sheet } from "lucide-react";
import { FeatureCard } from "@/components/features/FeatureCard";
import { FeatureLottie } from "@/components/features/FeatureLottie";
import { CreatorCard } from "@/components/ui/CreatorCard";
import { inr, type Creator } from "@/lib/format";
import creators from "@/data/sample-creators.json";

const sample = creators[0] as Creator;
// Same spread the app shows: mid × 0.6 to × 1.8, on a ₹0 to ₹30k track.
const low = Math.round(sample.costInr * 0.6);
const high = Math.round(sample.costInr * 1.8);
const pct = (n: number) => `${(n / 30000) * 100}%`;

export function Features() {
  return (
    <section id="features" aria-labelledby="features-title" className="section-y">
      <div className="container-x">
        <h2 id="features-title" className="max-w-[18ch] text-[clamp(32px,5vw,52px)] leading-[1.05] font-bold tracking-[-0.02em]">
          Everything you check before you DM a creator
        </h2>

        <div className="mt-12 grid gap-4 md:grid-cols-2 lg:grid-cols-6">
          {/* Large: ₹ cost estimate with a mini UI */}
          <FeatureCard className="md:col-span-2 lg:col-span-4 lg:row-span-2" cardClassName="gap-6">
            <div className="flex items-start gap-4">
              <FeatureLottie name="rupee" />
              <div>
                <h3 className="text-2xl font-bold tracking-[-0.01em] sm:text-[28px]">A ₹ estimate per reel, before you ask</h3>
                <p className="mt-2 max-w-[52ch] text-muted">
                  We start from median reel views × a tier rate, then adjust for niche, engagement, city tier and
                  language. You get a range, so you open the DM knowing the ballpark.
                </p>
              </div>
            </div>

            <div className="my-auto rounded-[16px] bg-lilac p-4 sm:p-5">
              <CreatorCard c={sample} tone={0} />
              <div className="mt-5 px-1">
                <div className="tabular flex items-baseline justify-between gap-3 text-sm">
                  <span className="font-bold">{inr(low)}</span>
                  <span className="text-xs text-muted">likely range per reel</span>
                  <span className="font-bold">{inr(high)}</span>
                </div>
                <div className="relative mt-2 h-2.5 rounded-full bg-ink/10" aria-hidden>
                  <span
                    className="absolute inset-y-0 rounded-full bg-mint"
                    style={{ left: pct(low), width: pct(high - low) }}
                  />
                  <span
                    className="absolute -top-1.5 h-[22px] w-1 -translate-x-1/2 rounded-full bg-violet"
                    style={{ left: pct(sample.costInr) }}
                  />
                </div>
                <ul className="mt-4 flex flex-wrap gap-2" aria-label="What adjusts the estimate">
                  <li className="chip bg-white">median reel views × tier rate</li>
                  <li className="chip bg-sun">niche</li>
                  <li className="chip bg-mint">engagement</li>
                  <li className="chip bg-coral">city tier</li>
                  <li className="chip bg-white">language</li>
                </ul>
              </div>
              <p className="mt-4 px-1 text-xs text-muted">Sample data, not real creators</p>
            </div>
          </FeatureCard>

          {/* Hinglish search */}
          <FeatureCard delay={0.06} className="lg:col-span-2">
            <FeatureLottie name="search" className="-ml-2" />
            <h3 className="mt-3 text-xl font-bold">Search the way you talk</h3>
            <p className="mt-2 text-muted">Type it in plain words or Hinglish, the way you&apos;d brief a teammate.</p>
            <div className="mt-4 flex flex-col items-start gap-2 text-sm">
              <span className="rounded-[12px] bg-lilac px-3 py-2">&ldquo;fitness creators in Pune under ₹20k&rdquo;</span>
              <span className="rounded-[12px] bg-lilac px-3 py-2">&ldquo;food bloggers Jaipur Hindi&rdquo;</span>
            </div>
          </FeatureCard>

          {/* Fake-follower risk band */}
          <FeatureCard delay={0.14} className="lg:col-span-2" cardClassName="sm:flex-row sm:items-center sm:gap-5 md:flex-col md:items-start md:gap-0">
            <FeatureLottie name="risk" className="-ml-2" />
            <div>
              <h3 className="mt-3 text-xl font-bold">A fake-follower risk band</h3>
              <p className="mt-2 text-muted">A plain band, not a mystery score: Low, or Check before you pay.</p>
              <div className="mt-4 flex gap-2">
                <span className="chip bg-mint font-bold">Low risk</span>
                <span className="chip bg-coral font-bold">Check</span>
              </div>
            </div>
          </FeatureCard>

          {/* Shortlist → report */}
          <FeatureCard delay={0.1} className="lg:col-span-2">
            <div className="flex gap-2" aria-hidden>
              <span className="grid size-11 place-items-center rounded-[12px] bg-sun">
                <FileText className="size-6 text-ink" strokeWidth={1.75} />
              </span>
              <span className="grid size-11 place-items-center rounded-[12px] bg-mint">
                <Sheet className="size-6 text-ink" strokeWidth={1.75} />
              </span>
            </div>
            <h3 className="mt-5 text-xl font-bold">Shortlist to client report</h3>
            <p className="mt-2 text-muted">
              Save creators to a shortlist, then export a client-ready PDF report, a CSV or a Google Sheet.
            </p>
          </FeatureCard>

          {/* Claude connector */}
          <FeatureCard
            delay={0.18}
            className="md:col-span-2 lg:col-span-4"
            cardClassName="gap-6 sm:flex-row sm:items-center"
          >
            <div className="sm:w-[44%]">
              <MessagesSquare aria-hidden className="size-6 text-violet" strokeWidth={1.75} />
              <h3 className="mt-4 text-xl font-bold">Works inside Claude</h3>
              <p className="mt-2 text-muted">
                Coming with early access: connect Flowingo to Claude, then search creators and build a shortlist right from a chat.
              </p>
            </div>
            <div role="group" className="flex flex-1 flex-col gap-2 text-sm" aria-label="Example chat">
              <p className="max-w-[90%] self-end rounded-[16px] rounded-br-[4px] bg-violet px-4 py-2.5 text-white">
                Find food creators in Jaipur who post in Hindi
              </p>
              <p className="max-w-[90%] rounded-[16px] rounded-bl-[4px] bg-lilac px-4 py-2.5">
                Found 4 matches. Added them to your <b>Jaipur launch</b> shortlist.
              </p>
              <span className="text-xs text-muted">Example chat</span>
            </div>
          </FeatureCard>
        </div>
      </div>
    </section>
  );
}
