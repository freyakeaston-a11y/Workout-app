"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient as createSupabase, type SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";

export default function ResetPasswordPage() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [fromEmail, setFromEmail] = useState(false);
  const client = useRef<SupabaseClient | null>(null);

  useEffect(() => {
    // Arriving from a reset email: the link puts a one-time sign-in in the URL after "#".
    const hash = new URLSearchParams(window.location.hash.slice(1));
    const access_token = hash.get("access_token");
    const refresh_token = hash.get("refresh_token");
    if (hash.get("error_description")) setMsg(`${hash.get("error_description")}. Ask for a new link from the sign-in page.`);
    if (access_token && refresh_token) {
      const c = createSupabase(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
        auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      });
      c.auth.setSession({ access_token, refresh_token }).then(({ error }) => {
        if (error) setMsg("This reset link has expired. Ask for a new one from the sign-in page.");
      });
      client.current = c;
      setFromEmail(true);
      history.replaceState(null, "", window.location.pathname);
    } else {
      // Signed in already (Me → Change password).
      client.current = createClient();
    }
  }, []);

  return (
    <main className="safe-top flex min-h-dvh flex-col justify-center px-6 py-10">
      <h1 className="font-display mb-2 text-[32px] font-bold">New password</h1>
      <p className="mb-6 text-[15px] text-mute">Choose a new password for your Pulse account.</p>
      <form
        className="space-y-3"
        onSubmit={async (e) => {
          e.preventDefault();
          if (password !== confirm) return setMsg("The passwords don't match.");
          if (!client.current) return;
          setBusy(true);
          const { error } = await client.current.auth.updateUser({ password });
          setBusy(false);
          if (error) {
            setMsg(/session|auth/i.test(error.message) ? "You're not signed in. Use 'Forgot your password?' on the sign-in page to get a new link." : error.message);
          } else if (fromEmail) {
            router.replace("/login?reset=done");
          } else {
            router.replace("/me");
          }
        }}
      >
        <input className="field" type="password" placeholder="New password" minLength={6} required value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" />
        <input className="field" type="password" placeholder="Type it again" minLength={6} required value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" />
        {msg && <p className="rounded-xl bg-raised px-4 py-3 text-[14px]">{msg}</p>}
        <button className="btn btn-primary w-full" disabled={busy}>{busy ? "Saving…" : "Save password"}</button>
      </form>
    </main>
  );
}
