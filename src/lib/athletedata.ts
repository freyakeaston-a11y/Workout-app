import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { auth, type OAuthClientProvider } from "@modelcontextprotocol/sdk/client/auth.js";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import type { OAuthClientInformationMixed, OAuthTokens } from "@modelcontextprotocol/sdk/shared/auth.js";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * athletedata (https://www.athletedata.health) links Apple Health, Oura, Garmin, WHOOP and more.
 * It is offered as an MCP server, so this app connects to it the same way Claude does:
 * OAuth sign-in, then calls its tools and reads sleep + steps from the results.
 */
export const ATHLETEDATA_URL = process.env.ATHLETEDATA_MCP_URL || "https://mcp.athletedata.health/mcp";
const PROVIDER = "athletedata";

type State = {
  client_info?: OAuthClientInformationMixed;
  tokens?: OAuthTokens;
  code_verifier?: string;
  discovery?: unknown;
};

async function loadState(userId: string): Promise<State> {
  const { data } = await createAdminClient().from("integrations").select("state").eq("user_id", userId).eq("provider", PROVIDER).maybeSingle();
  return (data?.state as State) ?? {};
}

async function patchState(userId: string, patch: Partial<State>) {
  const current = await loadState(userId);
  await createAdminClient().from("integrations").upsert({ user_id: userId, provider: PROVIDER, state: { ...current, ...patch } });
}

/** Stores the OAuth client, tokens and PKCE verifier per user in the server-only integrations table. */
export class AthletedataAuth implements OAuthClientProvider {
  authorizationUrl: URL | null = null;
  constructor(private userId: string) {}

  get redirectUrl() {
    return `${appUrl()}/api/athletedata/callback`;
  }
  get clientMetadata() {
    return {
      client_name: "Pulse workout app",
      redirect_uris: [this.redirectUrl],
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      token_endpoint_auth_method: "none",
    };
  }
  async clientInformation() {
    return (await loadState(this.userId)).client_info;
  }
  async saveClientInformation(info: OAuthClientInformationMixed) {
    await patchState(this.userId, { client_info: info });
  }
  async tokens() {
    return (await loadState(this.userId)).tokens;
  }
  async saveTokens(tokens: OAuthTokens) {
    await patchState(this.userId, { tokens });
  }
  redirectToAuthorization(url: URL) {
    this.authorizationUrl = url;
  }
  async saveCodeVerifier(v: string) {
    await patchState(this.userId, { code_verifier: v });
  }
  async codeVerifier() {
    const v = (await loadState(this.userId)).code_verifier;
    if (!v) throw new Error("Missing PKCE verifier. Start the connection again.");
    return v;
  }
  async invalidateCredentials(scope: "all" | "client" | "tokens" | "verifier" | "discovery") {
    if (scope === "all") await patchState(this.userId, { client_info: undefined, tokens: undefined, code_verifier: undefined });
    if (scope === "client") await patchState(this.userId, { client_info: undefined });
    if (scope === "tokens") await patchState(this.userId, { tokens: undefined });
    if (scope === "verifier") await patchState(this.userId, { code_verifier: undefined });
  }
}

export function appUrl() {
  // Vercel sets VERCEL_PROJECT_PRODUCTION_URL itself, so this works even if NEXT_PUBLIC_APP_URL was never added.
  const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  // Ignore a placeholder left in from setup (e.g. https://example.com).
  const set = process.env.NEXT_PUBLIC_APP_URL;
  const configured = set && !/example\.(com|org|net)|localhost/.test(set) ? set : "";
  return (configured || (vercel ? `https://${vercel}` : "http://localhost:3000")).replace(/\/$/, "");
}

/** Starts sign-in. Returns the athletedata sign-in page to send the person to, or null if already connected. */
export async function startConnect(userId: string) {
  const provider = new AthletedataAuth(userId);
  // A sign-in started with an old app address registered the wrong return link; start fresh.
  const info = (await loadState(userId)).client_info as { redirect_uris?: string[] } | undefined;
  if (info && !info.redirect_uris?.includes(provider.redirectUrl)) await provider.invalidateCredentials("all");
  const result = await auth(provider, { serverUrl: ATHLETEDATA_URL });
  return result === "REDIRECT" ? provider.authorizationUrl : null;
}

export async function finishConnect(userId: string, code: string) {
  const provider = new AthletedataAuth(userId);
  return auth(provider, { serverUrl: ATHLETEDATA_URL, authorizationCode: code });
}

export async function isConnected(userId: string) {
  return !!(await loadState(userId)).tokens;
}

export async function disconnect(userId: string) {
  await createAdminClient().from("integrations").delete().eq("user_id", userId).eq("provider", PROVIDER);
}

const SKIP = /analy|pattern|trend|correlat|dose|send|create|delete|update|write|upload|log_|plan|workout_to|recommend/;

// athletedata's own tool names for daily sleep, sleep stages and steps, best first.
const PREFERRED = [
  "oura_get_daily_sleep",
  "oura_get_sleep_periods",
  "oura_get_daily_activity",
  "oura_get_daily_readiness",
  "apple_health_get_sleep",
  "get_sleep",
  "get_daily_metrics",
  "garmin_get_sleep",
  "whoop_get_sleep",
  "oura_get_workouts",
];

/** Picks the tools that return sleep and steps. Device-specific tools for devices you haven't linked just return nothing. */
export function pickTools<T extends { name: string }>(tools: T[]): T[] {
  const byName = new Map(tools.map((t) => [t.name, t]));
  const out: T[] = PREFERRED.map((n) => byName.get(n)).filter((t): t is T => !!t);
  const extra = tools.filter(
    (t) => !SKIP.test(t.name) && !out.includes(t) && /apple_health.*(step|activity|daily|summary)|(^|_)steps?($|_)|daily_activity|daily_summar/.test(t.name),
  );
  out.push(...extra.slice(0, 3));
  const workouts = tools.filter((t) => !out.includes(t) && /^(apple_health|oura)_.*workouts?$|^apple_health_get_workouts?/.test(t.name));
  out.push(...workouts.slice(0, 2));
  if (out.length) return out.slice(0, 10);
  // Unknown tool names: fall back to anything that looks like sleep or steps.
  const usable = tools.filter((t) => !SKIP.test(t.name));
  return [...usable.filter((t) => /sleep/.test(t.name)).slice(0, 4), ...usable.filter((t) => /step|activity|summary/.test(t.name)).slice(0, 3)];
}

function ymd(d: Date) {
  return d.toISOString().slice(0, 10);
}

/** Fills date-ish arguments from a tool's input schema. Returns null when a required argument can't be filled. */
function argsFor(schema: { properties?: Record<string, { type?: string }>; required?: string[] } | undefined, days: number) {
  const props = schema?.properties ?? {};
  const end = new Date();
  const start = new Date(Date.now() - days * 86400000);
  const args: Record<string, unknown> = {};
  for (const [name, def] of Object.entries(props)) {
    const n = name.toLowerCase();
    if (/start|from|since|begin/.test(n)) args[name] = ymd(start);
    else if (/end|to$|until/.test(n)) args[name] = ymd(end);
    else if (/^date$|^day$/.test(n)) args[name] = ymd(end);
    else if (/days|lookback|limit|count/.test(n) && (def.type === "integer" || def.type === "number")) args[name] = days;
  }
  for (const req of schema?.required ?? []) if (!(req in args)) return null;
  return args;
}

const Days = z.object({
  days: z.array(
    z.object({
      date: z.string().describe("YYYY-MM-DD, the day the person woke up for sleep, or the day steps were counted"),
      sleep_minutes: z.number().nullable().describe("Total time asleep in minutes"),
      sleep_score: z.number().nullable().describe("Sleep quality or sleep score, 0-100 (Oura daily sleep score)"),
      readiness_score: z.number().nullable().describe("Oura readiness score (or a device's recovery score), 0-100"),
      deep_minutes: z.number().nullable().describe("Deep sleep in minutes"),
      rem_minutes: z.number().nullable().describe("REM sleep in minutes"),
      light_minutes: z.number().nullable().describe("Light (core) sleep in minutes"),
      awake_minutes: z.number().nullable().describe("Minutes awake during the night"),
      efficiency: z.number().nullable().describe("Sleep efficiency percent, 0-100"),
      resting_hr: z.number().nullable().describe("Lowest or average resting heart rate overnight, bpm"),
      bedtime: z.string().nullable().describe("ISO 8601 time they fell asleep (or went to bed), with timezone offset if known"),
      steps: z.number().nullable(),
    }),
  ),
  workouts: z
    .array(
      z.object({
        start: z.string().describe("ISO 8601 start time with timezone offset"),
        end: z.string().nullable().describe("ISO 8601 end time with timezone offset"),
        activity: z.string().nullable().describe("e.g. strength_training, walking, running"),
        kcal: z.number().nullable().describe("Active calories burned"),
        avg_hr: z.number().nullable().describe("Average heart rate, bpm"),
        max_hr: z.number().nullable().describe("Max heart rate, bpm"),
      }),
    )
    .describe("Every workout session recorded by the device, from the workout tool results"),
  source: z.string().describe("Which device or app the data came from, e.g. 'Oura' or 'Apple Health'"),
});

/** What each athletedata tool returned last sync, shown on the Sleep and steps screen to help fix problems. */
async function saveDebug(userId: string, notes: string[]) {
  const admin = createAdminClient();
  const { data } = await admin.from("integrations").select("state").eq("user_id", userId).eq("provider", PROVIDER).maybeSingle();
  if (data) await admin.from("integrations").update({ state: { ...(data.state as object), last_notes: notes.slice(0, 12) } }).eq("user_id", userId).eq("provider", PROVIDER);
}

/** Pulls the last few days of sleep and steps for one person and saves them. */
export async function syncHealth(userId: string, days = 7) {
  const result = await syncHealthInner(userId, days).catch((e: Error) => ({ error: e.message }));
  await createAdminClient()
    .from("integrations")
    .update({ last_error: "error" in result ? String(result.error).slice(0, 300) : null, ...("error" in result ? {} : { last_synced_at: new Date().toISOString() }) })
    .eq("user_id", userId)
    .eq("provider", PROVIDER);
  return result;
}

async function syncHealthInner(userId: string, days: number): Promise<{ ok: true; days: number } | { error: string }> {
  const provider = new AthletedataAuth(userId);
  if (!(await provider.tokens())) return { error: "Not connected to athletedata" };

  const client = new Client({ name: "pulse-workout-app", version: "1.0.0" });
  const transport = new StreamableHTTPClientTransport(new URL(ATHLETEDATA_URL), { authProvider: provider });
  const outputs: string[] = [];
  const tried: string[] = [];
  const notes: string[] = [];
  try {
    await client.connect(transport);
    const { tools } = await client.listTools();
    const picked = pickTools(tools);
    if (!picked.length) return { error: `athletedata didn't offer any sleep or step tools (it has: ${tools.map((t) => t.name).slice(0, 15).join(", ")})` };
    for (const tool of picked) {
      tried.push(tool.name);
      const args = argsFor(tool.inputSchema as Parameters<typeof argsFor>[0], days);
      if (!args) {
        notes.push(`${tool.name}: skipped (needs ${JSON.stringify((tool.inputSchema as { required?: string[] }).required ?? [])})`);
        continue;
      }
      try {
        const res = await client.callTool({ name: tool.name, arguments: args });
        const text = [
          ...((res.content as { type: string; text?: string }[]) ?? []).filter((c) => c.type === "text").map((c) => c.text ?? ""),
          // Some tools return their data as structured JSON instead of text.
          res.structuredContent ? JSON.stringify(res.structuredContent) : "",
        ]
          .filter(Boolean)
          .join("\n");
        const snippet = text.replace(/\s+/g, " ").slice(0, 90);
        if (res.isError) notes.push(`${tool.name}: error "${snippet}"`);
        else if (!text) notes.push(`${tool.name}: empty`);
        else {
          notes.push(`${tool.name}: ${text.length} chars "${snippet}"`);
          outputs.push(`### ${tool.name} (arguments ${JSON.stringify(args)})\n${text.slice(0, 40000)}`);
        }
      } catch (e) {
        notes.push(`${tool.name}: failed ${(e as Error).message.slice(0, 80)}`);
      }
    }
  } catch (err) {
    return { error: `Couldn't reach athletedata: ${(err as Error).message}` };
  } finally {
    await client.close().catch(() => {});
  }
  await saveDebug(userId, notes);
  if (!outputs.length) return { error: `athletedata returned no sleep or step data. ${notes.join(" | ").slice(0, 220)}` };

  // The tools return free-form text, so Claude turns it into rows.
  const anthropic = new Anthropic();
  const res = await anthropic.beta.messages.parse({
    model: "claude-opus-5-5",
    max_tokens: 8000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: "low", format: betaZodOutputFormat(Days) },
    messages: [
      {
        role: "user",
        content:
          `Extract one row per day of sleep, readiness and step data, plus every recorded workout session, from these health tool results. ` +
          `Durations given in seconds must be converted to minutes. If a night has several sleep periods, add up the main ones for that day. ` +
          `Use null for anything not present. Do not invent values.\n\n${outputs.join("\n\n")}`,
      },
    ],
  });
  const parsed = res.parsed_output;
  if (!parsed) return { error: "Couldn't read the health data." };
  if (!parsed.days.length && !parsed.workouts.length) return { error: `athletedata answered but had no days in it. ${notes.join(" | ").slice(0, 220)}` };

  const r = (v: number | null) => (v == null ? null : Math.round(v));
  const rows = parsed.days
    .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d.date))
    .map((d) => ({
      user_id: userId,
      day: d.date,
      sleep_minutes: d.sleep_minutes == null ? null : Math.round(d.sleep_minutes),
      sleep_score: d.sleep_score == null ? null : Math.round(d.sleep_score),
      readiness_score: r(d.readiness_score),
      bedtime: d.bedtime && !isNaN(Date.parse(d.bedtime)) ? new Date(d.bedtime).toISOString() : null,
      steps: d.steps == null ? null : Math.round(d.steps),
      deep_minutes: r(d.deep_minutes),
      rem_minutes: r(d.rem_minutes),
      light_minutes: r(d.light_minutes),
      awake_minutes: r(d.awake_minutes),
      efficiency: r(d.efficiency),
      resting_hr: r(d.resting_hr),
      source: parsed.source.slice(0, 40),
      updated_at: new Date().toISOString(),
    }));
  const admin = createAdminClient();
  if (rows.length) {
    // Keep anything entered by hand that the sync doesn't have.
    const { data: existing } = await admin.from("daily_health").select("*").eq("user_id", userId).in("day", rows.map((x) => x.day));
    const merged = rows.map((row) => {
      const old = (existing ?? []).find((e) => e.day === row.day) ?? {};
      const out: Record<string, unknown> = { ...old };
      for (const [k, v] of Object.entries(row)) if (v != null) out[k] = v;
      return out;
    });
    const { error } = await admin.from("daily_health").upsert(merged);
    if (error) return { error: `Couldn't save health data: ${error.message}` };
  }
  const sessions = parsed.workouts
    .filter((w) => !isNaN(Date.parse(w.start)))
    .map((w) => ({
      user_id: userId,
      started_at: new Date(w.start).toISOString(),
      ended_at: w.end && !isNaN(Date.parse(w.end)) ? new Date(w.end).toISOString() : null,
      activity: w.activity?.slice(0, 60) ?? null,
      kcal: r(w.kcal),
      avg_hr: r(w.avg_hr),
      max_hr: r(w.max_hr),
      source: parsed.source.slice(0, 40),
      updated_at: new Date().toISOString(),
    }));
  if (sessions.length) await admin.from("device_workouts").upsert(sessions);
  return { ok: true, days: rows.length };
}
