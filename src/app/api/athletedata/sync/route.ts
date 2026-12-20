import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { syncHealth } from "@/lib/athletedata";

export const maxDuration = 60;

export async function POST() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return NextResponse.json({ error: "Sign in first" }, { status: 401 });
  const result = await syncHealth(data.user.id).catch((e: Error) => ({ error: e.message }));
  revalidatePath("/health");
  revalidatePath("/me");
  revalidatePath("/feed");
  return NextResponse.json(result);
}
