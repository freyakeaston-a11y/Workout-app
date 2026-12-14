"use client";
import { useState, useTransition } from "react";
import { Trash2 } from "lucide-react";
import { deleteMyAccount } from "@/app/actions/account";
import { createClient } from "@/lib/supabase/client";

export function DeleteAccount() {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  if (!open)
    return (
      <button onClick={() => setOpen(true)} className="flex items-center gap-2 text-[15px] font-semibold text-danger">
        <Trash2 size={16} /> Delete my account and data
      </button>
    );
  return (
    <div className="space-y-3">
      <p className="text-[14px]">
        This permanently deletes your account and everything in it: posts, workouts, meals, photos, scores, sleep and health notes, water, plans and
        follows. It can&apos;t be undone. Copies of meals or workouts you shared stay with the people you shared them with.
      </p>
      <input className="field" value={text} onChange={(e) => setText(e.target.value)} placeholder="Type DELETE to confirm" autoCapitalize="characters" />
      {error && <p className="text-[13px] text-danger">{error}</p>}
      <div className="flex items-center gap-3">
        <button
          className="btn min-h-11 flex-1 bg-danger text-white"
          disabled={pending || text.trim().toUpperCase() !== "DELETE"}
          onClick={() =>
            start(async () => {
              const r = await deleteMyAccount(text);
              if ("error" in r) return setError(r.error ?? "Couldn't delete");
              await createClient().auth.signOut().catch(() => {});
              window.location.href = "/login";
            })
          }
        >
          {pending ? "Deleting…" : "Delete everything"}
        </button>
        <button className="text-[14px] text-mute" onClick={() => { setOpen(false); setText(""); setError(null); }}>Cancel</button>
      </div>
    </div>
  );
}
