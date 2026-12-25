// Sample data for demo mode (labelled "Sample data" on screen), backed by the fixed fixture in lib/fixture.ts.
import type { AttentionItem, AttentionResponse } from "./types";
import {
  FIXTURE_ALERTS,
  FIXTURE_BENCHMARK,
  FIXTURE_COMPETITORS,
  FIXTURE_HEALTH,
  FIXTURE_LEADS,
  FIXTURE_RULES,
  FIXTURE_RULES_STATS,
  FIXTURE_RULES_SUMMARY,
  fixtureLog,
  fixtureOverview,
  fixturePlan,
  fixtureCurve,
  fixtureFunnel,
  fixturePosts,
} from "./fixture";

export const demoOverview = fixtureOverview;
export const demoPosts = fixturePosts;
export const demoCurve = fixtureCurve;
export const demoFunnel = fixtureFunnel;
export const demoPlan = fixturePlan;
export const demoCompetitors = FIXTURE_COMPETITORS;
export const demoAlerts = FIXTURE_ALERTS;
export const demoBenchmark = FIXTURE_BENCHMARK;
export const demoHealth = FIXTURE_HEALTH;
export const demoLog = fixtureLog;
export const demoLeads = FIXTURE_LEADS;
const need = (o: Pick<AttentionItem, "id" | "kind" | "who" | "text" | "action"> & Partial<AttentionItem>): AttentionItem => ({ severity: "warn", count: 1, account: "chaiandcode", title: `${o.who}: ${o.text}`, ...o });
/** A person from the sample inbox (lib/inbox.ts) who wrote so many hours ago. Instagram allows an answer for 24 hours. */
const waits = (id: string, who: string, hoursAgo: number, text: string) => need({ id: "chat:" + id, kind: "chat_waiting", who, text, until: new Date(Date.now() + (24 - hoursAgo) * 36e5).toISOString(), action: { label: "Reply", href: "/automations/?tab=inbox&chat=" + id } });
/** The same shape as GET /api/attention, with the people, posts and comments of the sample account. */
const TODO: AttentionItem[] = [
  waits("s3", "Neel K", 21.6, "Is the winter menu available in Pune?"),
  waits("s2", "Glowkart", 5, "Hi! We would love a paid reel for our winter skincare range. Are you open to a collaboration?"),
  waits("s1", "Riya Sharma", 0.2, "18 January, Jaipur. Can you send prices?"),
  need({ id: "dm_blocked", kind: "dm_blocked", severity: "bad", who: "Instagram is blocking your replies", text: "1 reply did not go out today", action: { label: "Show me how", href: "/automations/?tab=rules&fix=access" } }),
  need({ id: "comments", kind: "comments_flagged", count: 2, who: "2 comments to check", text: "Earn daily from home, join my telegram t.me/fastcash", action: { label: "Check", href: "/automations/?tab=comments" } }),
  need({ id: "plan_stuck", kind: "plan_stuck", count: 2, who: "2 posts wait for an OK", text: "5 chai hacks for winter, Our 2026 in numbers", action: { label: "Send again", href: "/planner/?send=1" } }),
  need({ id: "plan_missed", kind: "plan_missed", who: "1 post did not go out", text: "Winter brew behind the scenes", action: { label: "Move it", href: "/planner/?open=9001" } }),
  need({ id: "alerts", kind: "alerts_unseen", who: "rivalchai has a reel that is taking off", text: "3.4 times their usual views", action: { label: "See it", href: "/competitors/" } }),
];
export const demoAttention: AttentionResponse = { count: TODO.reduce((n, i) => n + i.count, 0), items: TODO, waiting: { "": 3 } };
export const demoRules = FIXTURE_RULES;
export const demoRulesStats = FIXTURE_RULES_STATS;
export const demoRulesSummary = FIXTURE_RULES_SUMMARY;
