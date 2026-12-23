// Sample data for demo mode (labelled "Sample data" on screen), backed by the fixed fixture in lib/fixture.ts.
import {
  FIXTURE_ALERTS,
  FIXTURE_ATTENTION,
  FIXTURE_BENCHMARK,
  FIXTURE_COMPETITORS,
  FIXTURE_HEALTH,
  FIXTURE_LEADS,
  FIXTURE_RULES,
  FIXTURE_RULES_STATS,
  FIXTURE_RULES_SUMMARY,
  FIXTURE_USAGE,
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
export const demoAttention = FIXTURE_ATTENTION;
export const demoRules = FIXTURE_RULES;
export const demoRulesStats = FIXTURE_RULES_STATS;
export const demoRulesSummary = FIXTURE_RULES_SUMMARY;
export const demoUsage = FIXTURE_USAGE;
