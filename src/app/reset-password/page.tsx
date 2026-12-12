"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

export default function ResetPasswordPage() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  return (
    <main className="safe-top flex min-h-dvh flex-col justify-center px-6 py-10">
      <h1 className="font-display mb-2 text-[32px] font-bold">New password</h1>
      <p className="mb-6 text-[15px] text-mute">Choose a new password for your Pulse account.</p>
      <form
        className="space-y-3"
        onSubmit={async (e) => {
          e.preventDefault();
          if (password !== confirm) return setMsg("The passwords don't match.");
          setBusy(true);
          const { error } = await createClient().auth.updateUser({ password });
          setBusy(false);
          if (error) setMsg(/session/i.test(error.message) ? "This link didn't sign you in. Open the reset link on the same phone and browser where you asked for it, or ask for a new one." : error.message);
          else router.replace("/");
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
