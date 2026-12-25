/** Sign out: the server clears its cookies, we forget what this browser kept about the account. */
export async function signOut() {
  await fetch("/api/logout", { method: "POST", credentials: "same-origin" }).catch(() => {});
  document.cookie = "fg_at=; Path=/; Max-Age=0; SameSite=Lax";
  try { for (const k of Object.keys(localStorage)) if (k.startsWith("fg_c_") || k === "fg_ig" || k === "fg_demo") localStorage.removeItem(k); } catch { /* storage may be blocked */ }
  // A full load: nothing of the last person stays in memory.
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination
  location.href = "/login/";
}
