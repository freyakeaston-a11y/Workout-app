"use client";
import { useState, useTransition } from "react";
import { Check, Users } from "lucide-react";
import { shareMeal } from "@/app/actions/food";

type Friend = { id: string; display_name: string; username: string };

/** Adds the same meal to friends' days (and their saved meals). */
export function ShareMeal({ activityId, friends }: { activityId: string; friends: Friend[] }) {
  const [open, setOpen] = useState(false);
  const [sent, setSent] = useState<string[]>([]);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  if (!open) {
    return (
      <button className="btn btn-ghost w-full" onClick={() => setOpen(true)}>
        <Users size={16} /> Share this meal with a friend
      </button>
    );
  }
  return (
    <div className="card overflow-hidden">
      <div className="flex items-center justify-between px-4 pt-3 pb-2">
        <span className="text-[13px] font-semibold text-mute">Add the same meal to their day</span>
        <button className="text-[13px] font-semibold text-mute" onClick={() => setOpen(false)}>Done</button>
      </div>
      {friends.length === 0 ? (
        <p className="px-4 pb-4 text-[14px] text-mute">Add friends first, then you can share meals with them.</p>
      ) : (
        <ul className="divide-y divide-line border-t border-line">
          {friends.map((f) => {
            const done = sent.includes(f.id);
            return (
              <li key={f.id} className="flex items-center gap-3 px-4 py-2.5">
                <span className="min-w-0 flex-1 truncate text-[15px]">{f.display_name}</span>
                <button
                  disabled={pending || done}
                  onClick={() =>
                    start(async () => {
                      setError(null);
                      const r = await shareMeal(activityId, [f.id]);
                      if ("error" in r) setError(r.error);
                      else setSent((s) => [...s, f.id]);
                    })
                  }
                  className={`flex h-9 items-center gap-1 rounded-lg px-4 text-[13px] font-semibold ${done ? "text-accent" : "bg-accent text-accent-ink"}`}
                >
                  {done ? <><Check size={14} /> Added</> : "Add"}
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
