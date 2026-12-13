import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { appUrl, startConnect } from "@/lib/athletedata";

export async function GET() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return NextResponse.redirect(`${appUrl()}/login`);
  try {
    const url = await startConnect(data.user.id);
    return NextResponse.redirect(url ? url.toString() : `${appUrl()}/health?health=connected`);
  } catch (err) {
    return NextResponse.redirect(`${appUrl()}/health?health=error&msg=${encodeURIComponent((err as Error).message.slice(0, 120))}`);
  }
}
