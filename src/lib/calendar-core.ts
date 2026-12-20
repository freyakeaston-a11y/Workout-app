/**
 * Calendar planner: event kinds, "Time to self" slots and the ICS feed. Pure functions, safe on the client.
 * Times: `offset` is minutes behind UTC (as Date.getTimezoneOffset gives), so local wall clock = UTC - offset.
 */

export type EventKind = "social" | "travel" | "work" | "other";
export type CalEvent = { title: string; kind: EventKind; all_day: boolean; start_at: string; end_at: string; start_day: string | null; end_day: string | null };
export type CalLink = { url: string; label: string; kind: "auto" | EventKind };
export type Feeling = "good" | "normal" | "tired";
export type Slot = { start: string; end: string; day: string; urgent: boolean; kept: boolean; why: string };

export const EVENT_KINDS: { key: EventKind; label: string; color: string }[] = [
  { key: "social", label: "Social", color: "#d895a8" },
  { key: "travel", label: "Travel", color: "#8eaac8" },
  { key: "work", label: "Work", color: "#b8ab9c" },
  { key: "other", label: "Other", color: "#8b93a7" },
];
export const kindColor = (k: string) => EVENT_KINDS.find((x) => x.key === k)?.color ?? "#8b93a7";

export const CAL_DEFAULTS = {
  need_good: 2, // Time to self slots a week when you're feeling good
  need_normal: 3,
  need_tired: 4,
  fill_pct: 50, // a week is "filling up" once this % of its slots have plans
  urgent_pct: 75, // ...and slots turn urgent from this % (or when you're tired)
  open_lead_days: 21, // an open week gets nothing until it's this close
  trim_days: 3, // within this many days, drop suggested slots when feeling good
  readiness_good: 80,
  readiness_low: 70,
  energy_good: 4,
  energy_low: 2,
  weeks_ahead: 8,
  weekday_evening_start: "19:00",
  weekday_evening_end: "22:00",
  weekend_morning_start: "09:00",
  weekend_morning_end: "12:00",
  weekend_afternoon_start: "13:00",
  weekend_afternoon_end: "17:00",
  weekend_evening_start: "18:00",
  weekend_evening_end: "22:00",
  social_words: ["dinner", "drinks", "lunch", "brunch", "party", "birthday", "wedding", "date", "coffee", "catch up", "with", "bbq", "concert", "gig", "theatre", "cinema", "visit", "pub"],
  travel_words: ["flight", "fly", "train", "airport", "hotel", "trip", "travel", "holiday", "eurostar", "airbnb", "✈️"],
  work_words: ["work", "office", "meeting", "call", "shift", "client", "deadline", "conference"],
};
export type CalSettings = typeof CAL_DEFAULTS;
export const NUMBER_SETTINGS: { key: keyof CalSettings; label: string; hint?: string; min: number; max: number }[] = [
  { key: "fill_pct", label: "A week is filling up at (% of slots booked)", hint: "11 slots a week: 5 weekday evenings, 3 each weekend day", min: 0, max: 100 },
  { key: "urgent_pct", label: "Slots turn urgent at (% booked)", min: 0, max: 100 },
  { key: "open_lead_days", label: "Open weeks: start adding slots this many days ahead", min: 0, max: 90 },
  { key: "need_good", label: "Slots a week when feeling good", min: 0, max: 11 },
  { key: "need_normal", label: "Slots a week normally", min: 0, max: 11 },
  { key: "need_tired", label: "Slots a week when tired", min: 0, max: 11 },
  { key: "trim_days", label: "Days ahead to drop suggested slots when feeling good", min: 0, max: 14 },
  { key: "readiness_good", label: "Readiness that counts as good", min: 1, max: 100 },
  { key: "readiness_low", label: "Readiness that counts as low", min: 1, max: 100 },
  { key: "energy_good", label: "Energy that counts as good (1–5)", min: 1, max: 5 },
  { key: "energy_low", label: "Energy that counts as low (1–5)", min: 1, max: 5 },
  { key: "weeks_ahead", label: "Weeks to look ahead", min: 1, max: 9 },
];
export const TIME_SETTINGS: { key: keyof CalSettings; label: string }[] = [
  { key: "weekday_evening_start", label: "Weekday evening from" },
  { key: "weekday_evening_end", label: "Weekday evening to" },
  { key: "weekend_morning_start", label: "Weekend morning from" },
  { key: "weekend_morning_end", label: "Weekend morning to" },
  { key: "weekend_afternoon_start", label: "Weekend afternoon from" },
  { key: "weekend_afternoon_end", label: "Weekend afternoon to" },
  { key: "weekend_evening_start", label: "Weekend evening from" },
  { key: "weekend_evening_end", label: "Weekend evening to" },
];
export const WORD_SETTINGS: { key: "social_words" | "travel_words" | "work_words"; label: string }[] = [
  { key: "social_words", label: "Social words" },
  { key: "travel_words", label: "Travel words" },
  { key: "work_words", label: "Work words" },
];

export function calSettings(raw: unknown): CalSettings {
  const r = (raw ?? {}) as Record<string, unknown>;
  const out = { ...CAL_DEFAULTS } as Record<string, unknown>;
  for (const [k, def] of Object.entries(CAL_DEFAULTS)) {
    const v = r[k];
    if (typeof def === "number" && typeof v === "number" && Number.isFinite(v)) out[k] = v;
    else if (typeof def === "string" && typeof v === "string" && /^\d{2}:\d{2}$/.test(v)) out[k] = v;
    else if (Array.isArray(def) && Array.isArray(v)) out[k] = v.filter((x) => typeof x === "string" && x.trim()).map((x: string) => x.trim().toLowerCase());
  }
  return out as CalSettings;
}

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const has = (text: string, words: string[]) => words.some((w) => w && new RegExp(`(^|[^\\p{L}])${esc(w)}($|[^\\p{L}])`, "iu").test(text));

/** Travel beats work beats social; anything else is "other". */
export function classify(title: string, linkKind: CalLink["kind"], s: CalSettings): EventKind {
  if (linkKind !== "auto") return linkKind;
  if (has(title, s.travel_words)) return "travel";
  if (has(title, s.work_words)) return "work";
  if (has(title, s.social_words)) return "social";
  return "other";
}

// ---- dates -------------------------------------------------------------
export function addDay(day: string, n: number) {
  const [y, m, d] = day.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}
export const weekdayOf = (day: string) => (new Date(day + "T12:00:00Z").getUTCDay() + 6) % 7; // Monday = 0
export const mondayOfDay = (day: string) => addDay(day, -weekdayOf(day));
const minutesOf = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));
/** UTC instant of a local wall-clock time. */
export const atLocal = (day: string, minutes: number, offset: number) => new Date(Date.parse(day + "T00:00:00Z") + (minutes + offset) * 60000);
export const localDay = (iso: string | Date, offset: number) => new Date(new Date(iso).getTime() - offset * 60000).toISOString().slice(0, 10);
export const localTime = (iso: string | Date, offset: number) => new Date(new Date(iso).getTime() - offset * 60000).toISOString().slice(11, 16);

/** Which local days an event touches. */
export function eventDays(e: CalEvent, offset: number): string[] {
  if (e.all_day && e.start_day) {
    const out: string[] = [];
    const end = e.end_day && e.end_day > e.start_day ? e.end_day : addDay(e.start_day, 1);
    for (let d = e.start_day; d < end && out.length < 60; d = addDay(d, 1)) out.push(d);
    return out;
  }
  const first = localDay(e.start_at, offset);
  const last = localDay(new Date(new Date(e.end_at).getTime() - 1), offset);
  const out = [first];
  for (let d = addDay(first, 1); d <= last && out.length < 60; d = addDay(d, 1)) out.push(d);
  return out;
}

export function feelingOf(readiness: number | null, energy: number | null, mode: string | null, s: CalSettings): { feeling: Feeling; why: string } {
  const bits: string[] = [];
  if (readiness != null) bits.push(`readiness ${readiness}`);
  if (energy != null) bits.push(`energy ${Math.round(energy * 10) / 10}/5`);
  const what = bits.length ? bits.join(", ") : "no readiness or energy yet";
  if (mode === "under") return { feeling: "tired", why: "you're feeling under this week" };
  if ((readiness != null && readiness < s.readiness_low) || (energy != null && energy <= s.energy_low)) return { feeling: "tired", why: what };
  const goodReady = readiness != null && readiness >= s.readiness_good;
  const goodEnergy = energy != null && energy >= s.energy_good;
  if ((goodReady && (energy == null || goodEnergy)) || (readiness == null && goodEnergy)) return { feeling: "good", why: what };
  if (mode === "holiday") return { feeling: "good", why: "you're on holiday this week" };
  return { feeling: "normal", why: what };
}

export type DaySlot = { day: string; part: "morning" | "afternoon" | "evening"; start: Date; end: Date };

/** The week's slots: each weekday evening, and morning, afternoon and evening at weekends. */
export function slotsOfWeek(monday: string, s: CalSettings, offset: number): DaySlot[] {
  const out: DaySlot[] = [];
  for (let i = 0; i < 7; i++) {
    const day = addDay(monday, i);
    const parts: [DaySlot["part"], string, string][] = i < 5
      ? [["evening", s.weekday_evening_start, s.weekday_evening_end]]
      : [["morning", s.weekend_morning_start, s.weekend_morning_end], ["afternoon", s.weekend_afternoon_start, s.weekend_afternoon_end], ["evening", s.weekend_evening_start, s.weekend_evening_end]];
    for (const [part, a, b] of parts) {
      const from = minutesOf(a);
      const to = minutesOf(b);
      if (to > from) out.push({ day, part, start: atLocal(day, from, offset), end: atLocal(day, to, offset) });
    }
  }
  return out;
}

/**
 * Plans "Time to self" slots.
 * - Every weekday evening and each weekend morning, afternoon and evening is a slot. A slot is booked if anything in
 *   your calendar overlaps it, or the day has travel.
 * - A week that's filling up (fill_pct of its slots booked) gets Time to self straight away, however far ahead.
 * - An open week gets nothing until it's within open_lead_days; then how many depends on how you feel.
 * - Urgent when the week is very full (urgent_pct) or you're tired. Close days drop suggested slots when you feel good.
 * - Slots you keep always stay; dismissed ones never come back.
 */
export function planSlots(opts: {
  events: CalEvent[];
  now: Date;
  offset: number;
  feeling: Feeling;
  settings: CalSettings;
  kept: string[];
  dismissed: string[];
}): Slot[] {
  const { events, now, offset, feeling, settings: s } = opts;
  const kept = new Set(opts.kept.map((x) => new Date(x).toISOString()));
  const dismissed = new Set(opts.dismissed.map((x) => new Date(x).toISOString()));
  const today = localDay(now, offset);
  const monday = mondayOfDay(today);
  const travelDays = new Set(events.filter((e) => e.kind === "travel").flatMap((e) => eventDays(e, offset)));
  const booked = (sl: DaySlot) =>
    travelDays.has(sl.day) || events.some((e) => !e.all_day && Date.parse(e.start_at) < sl.end.getTime() && Date.parse(e.end_at) > sl.start.getTime());
  const partName = { morning: "morning", afternoon: "afternoon", evening: "evening" };
  const needFor = (f: Feeling) => (f === "good" ? s.need_good : f === "tired" ? s.need_tired : s.need_normal);

  const out: Slot[] = [];
  for (let w = 0; w < s.weeks_ahead; w++) {
    const wkStart = addDay(monday, w * 7);
    const all = slotsOfWeek(wkStart, s, offset);
    const taken = all.filter(booked);
    const pct = all.length ? Math.round((100 * taken.length) / all.length) : 0;
    const filling = pct >= s.fill_pct;
    const veryFull = pct >= s.urgent_pct;
    const free = all.filter((sl) => !booked(sl) && sl.start.getTime() > now.getTime() + 30 * 60000);
    const daysAway = (d: string) => Math.round((Date.parse(d) - Date.parse(today)) / 86400000);
    // Open weeks only get slots once they're close; filling weeks get them now.
    const eligible = filling ? free : free.filter((sl) => daysAway(sl.day) <= s.open_lead_days);
    const keptHere = free.filter((sl) => kept.has(sl.start.toISOString()));
    if (!eligible.length && !keptHere.length) continue;

    // Further out than this week and next we can't know how you'll feel, so use the normal number.
    const f: Feeling = w < 2 ? feeling : "normal";
    let need = needFor(f) + (veryFull ? 1 : 0);
    if (w === 0) need = Math.round((need * new Set(free.map((x) => x.day)).size) / 7) || (free.length ? 1 : 0);
    const urgentWeek = veryFull || (w < 2 && feeling === "tired");

    // Prefer the day after something social, spread out, and evenings over daytime at weekends.
    const busyDays = new Set(taken.map((x) => x.day));
    const score = (sl: DaySlot) => (busyDays.has(addDay(sl.day, -1)) ? 3 : 0) - (busyDays.has(sl.day) ? 1 : 0) + (sl.part === "evening" ? 0.5 : 0);
    const chosen: DaySlot[] = [...keptHere];
    const pool = eligible.filter((sl) => !dismissed.has(sl.start.toISOString()) && !chosen.includes(sl));
    while (chosen.length < need && pool.length) {
      const near = (sl: DaySlot) => (chosen.some((c) => Math.abs(Date.parse(c.day) - Date.parse(sl.day)) <= 86400000) ? 2 : 0);
      pool.sort((a, b) => score(b) - near(b) - (score(a) - near(a)) || a.start.getTime() - b.start.getTime());
      chosen.push(pool.shift()!);
    }
    chosen.sort((a, b) => a.start.getTime() - b.start.getTime());
    for (const c of chosen) {
      const isKept = kept.has(c.start.toISOString());
      if (!isKept && !urgentWeek && feeling === "good" && daysAway(c.day) <= s.trim_days) continue;
      const why = `${filling ? `week ${pct}% booked` : "an open week"}, free ${partName[c.part]}${busyDays.has(addDay(c.day, -1)) ? " after a busy day" : ""}`;
      out.push({ start: c.start.toISOString(), end: c.end.toISOString(), day: c.day, urgent: urgentWeek, kept: isKept, why });
    }
  }
  return out;
}

// ---- ICS feed ------------------------------------------------------------
const icsDate = (iso: string) => new Date(iso).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
const icsText = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\n/g, "\\n");
const bytes = (s: string) => new TextEncoder().encode(s).length;
function fold(line: string) {
  const out: string[] = [];
  let rest = line;
  while (bytes(rest) > 74) {
    let cut = 74;
    while (bytes(rest.slice(0, cut)) > 74) cut--;
    out.push(rest.slice(0, cut));
    rest = " " + rest.slice(cut);
  }
  out.push(rest);
  return out.join("\r\n");
}

export function slotsToIcs(slots: Slot[], appUrl: string) {
  const stamp = icsDate(new Date().toISOString());
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Pulse//Time to self//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "X-WR-CALNAME:Time to self",
    "X-WR-CALDESC:Suggested by Pulse from your calendar\\, sleep and energy",
    "X-PUBLISHED-TTL:PT1H",
    "REFRESH-INTERVAL;VALUE=DURATION:PT1H",
  ];
  for (const sl of slots) {
    lines.push(
      "BEGIN:VEVENT",
      `UID:self-${icsDate(sl.start)}@pulse`,
      `DTSTAMP:${stamp}`,
      `DTSTART:${icsDate(sl.start)}`,
      `DTEND:${icsDate(sl.end)}`,
      `SUMMARY:${icsText(sl.urgent ? "Time to self – urgent" : "Time to self – suggested")}`,
      `DESCRIPTION:${icsText(`Why: ${sl.why}. Keep or dismiss it in Pulse: ${appUrl}/calendar`)}`,
      "TRANSP:TRANSPARENT",
      "END:VEVENT",
    );
  }
  lines.push("END:VCALENDAR");
  return lines.map(fold).join("\r\n") + "\r\n";
}
