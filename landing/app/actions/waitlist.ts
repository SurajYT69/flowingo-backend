"use server";

export type WaitlistState =
  | { ok: true }
  | { ok: false; errors: Partial<Record<"contact" | "role", string>> }
  | null;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const HANDLE = /^@[A-Za-z0-9._]{1,30}$/; // Instagram: letters, numbers, . and _, max 30
const ROLES = ["brand", "agency", "creator"];

/** Validates only. Saves nothing and makes no network calls. */
export async function joinWaitlist(_prev: WaitlistState, formData: FormData): Promise<WaitlistState> {
  // Honeypot filled = bot. Pretend success so it learns nothing.
  if (String(formData.get("company_site") ?? "") !== "") return { ok: true };

  const contact = String(formData.get("contact") ?? "").trim();
  const role = String(formData.get("role") ?? "");
  const errors: Partial<Record<"contact" | "role", string>> = {};

  if (!(contact.length <= 254 && (EMAIL.test(contact) || HANDLE.test(contact)))) {
    errors.contact = "Enter an email like name@brand.in or an Instagram handle like @yourbrand";
  }
  if (!ROLES.includes(role)) errors.role = "Pick Brand, Agency or Creator";

  if (errors.contact || errors.role) return { ok: false, errors };

  // TODO: persist to Supabase waitlist table (owner approval pending)
  return { ok: true };
}
