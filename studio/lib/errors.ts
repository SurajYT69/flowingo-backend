import { ApiError } from "./api";

const CODE = /\s*\((?:#|code )?-?\d+(?:[/,]\s*\d+)*\)\s*/gi;

/** An error in words a shop owner understands: what happened and what to do. Never a code. */
export function plainError(e: unknown): string {
  const status = e instanceof ApiError ? e.status : undefined;
  const raw = e instanceof Error ? e.message.trim() : "";
  if (!raw || /failed to fetch|networkerror|load failed|network request failed/i.test(raw)) return "There is no internet connection, or Flowingo did not answer.";
  if (/^request failed/i.test(raw) || (status && status >= 500 && /internal server error|bad gateway|gateway time/i.test(raw))) return "Flowingo did not answer in time.";
  if (/request limit|rate limit|too many calls|hourly limit/i.test(raw)) return "Instagram has had enough questions for this hour. Your numbers come back by themselves, usually within an hour.";
  // Meta's own words are for programmers. What the customer can do about them is one of these three things.
  if (/access token|session has|(missing|requires?|does not have|without|lacks?) [^.]{0,60}permission|permissions? error|not authorized|unsupported (get|post) request|cannot be loaded due to missing|oauth/i.test(raw)) return "Instagram does not let us in any more. Connect this account again in Settings.";
  if (/graph api|developers\.facebook\.com|\(#\d+\)|unknown error|unexpected error|fbtrace/i.test(raw)) return "Instagram answered with a problem of its own. Try again in a few minutes.";
  const t = raw.replace(CODE, " ").replace(/\s*\(access \w+\)/i, "").replace(/\s{2,}/g, " ").trim();
  return /[.!?]$/.test(t) ? t : t + ".";
}
