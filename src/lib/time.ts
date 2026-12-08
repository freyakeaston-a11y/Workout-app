import "server-only";
import { cookies } from "next/headers";

/** The viewer's clock, from the "tzo" cookie (minutes behind UTC, as Date.getTimezoneOffset gives). */
export async function viewerClock() {
  const raw = (await cookies()).get("tzo")?.value;
  const offset = raw && /^-?\d+$/.test(raw) ? Number(raw) : 0;
  const local = new Date(Date.now() - offset * 60000); // UTC fields of this = viewer's wall clock
  const todayKey = local.toISOString().slice(0, 10);
  const startOfDay = new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate()) + offset * 60000);
  const weekday = (local.getUTCDay() + 6) % 7; // Monday = 0
  return { offset, todayKey, startOfDay, weekday };
}
