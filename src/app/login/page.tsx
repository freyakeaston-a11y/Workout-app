"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { createClient as createSupabase } from "@supabase/supabase-js";

/** Where to go after signing in: back to the page that sent you here (e.g. a shared workout link). */
function nextPath() {
  const n = new URLSearchParams(window.location.search).get("next");
  return n && n.startsWith("/") && !n.startsWith("//") ? n : "/";
}

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<"in" | "up" | "forgot">("in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    if (q.get("reset") === "done") setMsg("Password changed. Sign in with your new password.");
    else if (q.get("link") === "expired")
      setMsg("That email link didn't work. Links only work once, and must be opened in the same browser you asked from. Try again below.");
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    const supabase = createClient();
    if (mode === "forgot") {
      // Implicit flow: the reset link carries its own sign-in token, so it works
      // even if it's opened in a different browser, phone or email app.
      const implicit = createSupabase(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
        auth: { flowType: "implicit", persistSession: false, autoRefreshToken: false },
      });
      const { error } = await implicit.auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/reset-password` });
      setMsg(error ? error.message : "If that email has an account, a reset link is on its way. Check your inbox and spam.");
    } else if (mode === "in") {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) setMsg(error.message);
      else router.replace(nextPath());
    } else {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: { display_name: name.trim(), username: username.trim().toLowerCase() },
          emailRedirectTo: `${window.location.origin}/auth/callback`,
        },
      });
      if (error) setMsg(error.message);
      else if (!data.session) setMsg("Check your email to confirm your account, then sign in.");
      else router.replace(nextPath());
    }
    setBusy(false);
  }

  return (
    <main className="safe-top flex min-h-dvh flex-col justify-center px-6 py-10">
      <div className="mb-10">
        <div className="font-display text-[44px] leading-none font-bold tracking-tight">
          Pulse<span className="text-accent">.</span>
        </div>
        <p className="mt-3 text-[17px] text-mute">Train together. Share every lift, run, swim and meal with your people.</p>
      </div>

      <form onSubmit={submit} className="space-y-3">
        {mode === "up" && (
          <>
            <input className="field" placeholder="Your name" value={name} onChange={(e) => setName(e.target.value)} required autoComplete="name" />
            <input
              className="field"
              placeholder="Username (e.g. freya.lifts)"
              value={username}
              onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_.]/g, ""))}
              required
              minLength={3}
              maxLength={24}
              autoCapitalize="none"
            />
          </>
        )}
        <input className="field" type="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" />
        {mode !== "forgot" && (
        <input
          className="field"
          type="password"
          placeholder="Password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          minLength={6}
          autoComplete={mode === "in" ? "current-password" : "new-password"}
        />
        )}
        {msg && <p className="rounded-xl bg-raised px-4 py-3 text-[14px] text-ink/90">{msg}</p>}
        <button className="btn btn-primary w-full" disabled={busy}>
          {busy ? "One sec…" : mode === "in" ? "Sign in" : mode === "up" ? "Create account" : "Send reset link"}
        </button>
      </form>

      {mode === "in" && (
        <button type="button" onClick={() => { setMode("forgot"); setMsg(null); }} className="mt-4 text-center text-[15px] text-mute">
          Forgot your password?
        </button>
      )}
      <button type="button" onClick={() => { setMode(mode === "in" ? "up" : "in"); setMsg(null); }} className="mt-4 text-center text-[15px] text-mute">
        {mode === "in" ? "New here? Create an account" : "Back to sign in"}
      </button>
    </main>
  );
}
