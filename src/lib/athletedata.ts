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

const SKIP = /analy|pattern|trend|correlat|dose|send|create|delete|update|write|upload|log_|plan|workout_to/;

function pickTools<T extends { name: string }>(tools: T[]): T[] {
  const usable = tools.filter((t) => !SKIP.test(t.name));
  const sleep = usable.filter((t) => /sleep/.test(t.name) && !/stage|hrv/.test(t.name)).slice(0, 3);
  const steps = usable.filter((t) => /step|daily_activity|activity_summary|daily_summary/.test(t.name)).slice(0, 3);
  return [...sleep, ...steps];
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
      sleep_score: z.number().nullable().describe("Sleep quality or sleep score, 0-100"),
      bedtime: z.string().nullable().describe("ISO 8601 time they fell asleep (or went to bed), with timezone offset if known"),
      steps: z.number().nullable(),
    }),
  ),
  source: z.string().describe("Which device or app the data came from, e.g. 'Oura' or 'Apple Health'"),
});

/** Pulls the last few days of sleep and steps for one person and saves them. */
export async function syncHealth(userId: string, days = 7) {
  const provider = new AthletedataAuth(userId);
  if (!(await provider.tokens())) return { error: "Not connected to athletedata" };

  const client = new Client({ name: "pulse-workout-app", version: "1.0.0" });
  const transport = new StreamableHTTPClientTransport(new URL(ATHLETEDATA_URL), { authProvider: provider });
  const outputs: string[] = [];
  try {
    await client.connect(transport);
    const { tools } = await client.listTools();
    for (const tool of pickTools(tools)) {
      const args = argsFor(tool.inputSchema as Parameters<typeof argsFor>[0], days);
      if (!args) continue;
      try {
        const res = await client.callTool({ name: tool.name, arguments: args });
        const text = (res.content as { type: string; text?: string }[])
          .filter((c) => c.type === "text")
          .map((c) => c.text)
          .join("\n");
        if (text && !res.isError) outputs.push(`### ${tool.name}\n${text.slice(0, 20000)}`);
      } catch {
        // One tool failing (e.g. a device the person hasn't linked) shouldn't stop the others.
      }
    }
  } catch (err) {
    return { error: `Couldn't reach athletedata: ${(err as Error).message}` };
  } finally {
    await client.close().catch(() => {});
  }
  if (!outputs.length) return { error: "athletedata returned no sleep or step data. Check a device is linked in athletedata." };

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
          `Extract one row per day of sleep and step data from these health tool results. ` +
          `Use null for anything not present. Do not invent values.\n\n${outputs.join("\n\n")}`,
      },
    ],
  });
  const parsed = res.parsed_output;
  if (!parsed) return { error: "Couldn't read the health data." };

  const rows = parsed.days
    .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d.date))
    .map((d) => ({
      user_id: userId,
      day: d.date,
      sleep_minutes: d.sleep_minutes == null ? null : Math.round(d.sleep_minutes),
      sleep_score: d.sleep_score == null ? null : Math.round(d.sleep_score),
      bedtime: d.bedtime && !isNaN(Date.parse(d.bedtime)) ? new Date(d.bedtime).toISOString() : null,
      steps: d.steps == null ? null : Math.round(d.steps),
      source: parsed.source.slice(0, 40),
      updated_at: new Date().toISOString(),
    }));
  const admin = createAdminClient();
  if (rows.length) await admin.from("daily_health").upsert(rows);
  await admin.from("integrations").update({ last_synced_at: new Date().toISOString() }).eq("user_id", userId).eq("provider", PROVIDER);
  return { ok: true, days: rows.length };
}
