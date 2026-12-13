import { cache } from "react";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

export async function createClient() {
  const cookieStore = await cookies();
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => cookieStore.getAll(),
        setAll: (list) => {
          try {
            list.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
          } catch {
            // Called from a Server Component: the middleware refreshes the session instead.
          }
        },
      },
    },
  );
}

export type SessionUser = { id: string; email?: string; user_metadata: Record<string, unknown> };

/**
 * The signed-in user, checked once per request (layout and page share it).
 * getClaims verifies the session token locally when the project uses signing keys,
 * so most taps don't wait on a round trip to Supabase's auth server.
 */
export const currentUser = cache(async () => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const c = data?.claims;
  const user: SessionUser | null = c?.sub
    ? { id: c.sub, email: c.email as string | undefined, user_metadata: (c.user_metadata as Record<string, unknown>) ?? {} }
    : null;
  return { supabase, user };
});

/** The signed-in user, or a redirect to /login. */
export async function requireUser() {
  const { supabase, user } = await currentUser();
  if (!user) {
    const { redirect } = await import("next/navigation");
    redirect("/login");
  }
  return { supabase, user: user! };
}
