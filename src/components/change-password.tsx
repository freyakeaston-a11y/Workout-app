"use client";
import { useState, useTransition } from "react";
import { createClient } from "@/lib/supabase/client";

export function ChangePassword() {
  const [open, setOpen] = useState(false);
  const [a, setA] = useState("");
  const [b, setB] = useState("");
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  if (!open) return <button onClick={() => setOpen(true)} className="text-[15px] font-semibold">Change password</button>;
  return (
    <form
      className="space-y-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (a.length < 8) return setMsg("Use at least 8 characters.");
        if (a !== b) return setMsg("The two passwords don't match.");
        start(async () => {
          const { error } = await createClient().auth.updateUser({ password: a });
          setMsg(error ? error.message : "Password changed.");
          if (!error) { setA(""); setB(""); }
        });
      }}
    >
      <input type="password" autoComplete="new-password" className="field" placeholder="New password" value={a} onChange={(e) => setA(e.target.value)} />
      <input type="password" autoComplete="new-password" className="field" placeholder="New password again" value={b} onChange={(e) => setB(e.target.value)} />
      <div className="flex items-center gap-3">
        <button className="btn btn-primary min-h-11" disabled={pending}>{pending ? "Saving…" : "Save password"}</button>
        <button type="button" className="text-[14px] text-mute" onClick={() => { setOpen(false); setMsg(null); }}>Cancel</button>
      </div>
      {msg && <p className="text-[13px] text-mute">{msg}</p>}
    </form>
  );
}
