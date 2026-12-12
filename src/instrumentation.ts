export async function register() {
  process.env.TZ ||= "Europe/Vienna";
  if (process.env.NEXT_RUNTIME !== "nodejs" || process.env.NODE_ENV !== "production") return;
  const missing = ["AUTH_SECRET", "ADMIN_PASSWORD", "FOCUS_TOKEN"].filter((key) => !process.env[key]);
  if (missing.length) throw new Error(`Missing environment variables: ${missing.join(", ")}`);
  if (process.env.AUTH_SECRET!.length < 32) throw new Error("AUTH_SECRET must be at least 32 characters");
  if (process.env.ADMIN_PASSWORD!.length < 16) console.warn("ADMIN_PASSWORD is short; use at least 16 characters");
  const { scheduleBackups } = await import("@/lib/backup");
  scheduleBackups();
}
