"use client";
import { useState, useTransition } from "react";
import { Check, Send } from "lucide-react";
import { shareTemplate } from "@/app/actions/share";

type Friend = { id: string; display_name: string; username: string };

export function ShareTemplate({ templateId, friends }: { templateId: string; friends: Friend[] }) {
  const [open, setOpen] = useState(false);
  const [sent, setSent] = useState<string[]>([]);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  if (!open) {
    return (
      <button className="btn btn-ghost w-full" onClick={() => setOpen(true)}>
        <Send size={16} /> Share with a friend
      </button>
    );
  }
  return (
    <div className="card overflow-hidden">
      <div className="flex items-center justify-between px-4 pt-3 pb-2">
        <span className="text-[13px] font-semibold text-mute">Send a copy to</span>
        <button className="text-[13px] font-semibold text-mute" onClick={() => setOpen(false)}>Done</button>
      </div>
      {friends.length === 0 ? (
        <p className="px-4 pb-4 text-[14px] text-mute">Add friends first, then you can share workouts with them.</p>
      ) : (
        <ul className="divide-y divide-line border-t border-line">
          {friends.map((f) => {
            const done = sent.includes(f.id);
            return (
              <li key={f.id} className="flex items-center gap-3 px-4 py-2.5">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px]">{f.display_name}</span>
                  <span className="block text-[12px] text-mute">@{f.username}</span>
                </span>
                <button
                  disabled={pending || done}
                  onClick={() =>
                    start(async () => {
                      setError(null);
                      const r = await shareTemplate(templateId, f.id);
                      if ("error" in r && r.error) setError(r.error);
                      else setSent((s) => [...s, f.id]);
                    })
                  }
                  className={`flex h-9 items-center gap-1 rounded-full px-4 text-[13px] font-semibold ${done ? "text-accent" : "bg-ink text-bg"}`}
                >
                  {done ? <><Check size={14} /> Sent</> : "Send"}
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {error && <p className="px-4 pb-3 text-[13px] text-danger">{error}</p>}
    </div>
  );
}
