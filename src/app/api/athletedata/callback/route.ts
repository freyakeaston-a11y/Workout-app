import { after, NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { appUrl, finishConnect, syncHealth } from "@/lib/athletedata";

export const maxDuration = 120;

export async function GET(req: NextRequest) {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return NextResponse.redirect(`${appUrl()}/login`);
  const code = req.nextUrl.searchParams.get("code");
  if (!code) return NextResponse.redirect(`${appUrl()}/health?health=error&msg=${encodeURIComponent(req.nextUrl.searchParams.get("error") ?? "No code")}`);
  try {
    await finishConnect(data.user.id, code);
    const userId = data.user.id;
    after(() => syncHealth(userId, 14).then(() => undefined).catch(() => undefined));
    return NextResponse.redirect(`${appUrl()}/health?health=connected`);
  } catch (err) {
    return NextResponse.redirect(`${appUrl()}/health?health=error&msg=${encodeURIComponent((err as Error).message.slice(0, 120))}`);
  }
}
