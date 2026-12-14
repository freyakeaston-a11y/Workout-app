"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Download } from "lucide-react";
import { loadFourDaySplit } from "@/app/actions/split";

/** One tap to add the four-day split (and, for its owner, the sessions saved in the old page). */
export function SplitLoader({ offerHistory }: { offerHistory: boolean }) {
  const router = useRouter();
  const [history, setHistory] = useState(offerHistory);
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <div className="card space-y-3 p-4">
      <div>
        <div className="text-[15px] font-semibold">Load the four-day split</div>
        <div className="text-[13px] text-mute">Shoulders, Arms, Quads &amp; Glutes, Hamstrings &amp; Abs, with targets and starting weights. Workouts you already have with these names get the missing exercises added; nothing is removed.</div>
      </div>
      {offerHistory && (
        <label className="flex items-center gap-2 text-[14px]">
          <input type="checkbox" checked={history} onChange={(e) => setHistory(e.target.checked)} className="h-4 w-4 accent-[var(--color-accent)]" />
          Also bring over my 9 saved sessions (Oct 11 to Dec 13)
        </label>
      )}
      <button
        className="btn btn-primary w-full"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const r = await loadFourDaySplit(history);
            if ("error" in r) return setMsg(r.error);
            setMsg(`Updated ${r.workouts} workout${r.workouts === 1 ? "" : "s"}${r.sessions ? ` and added ${r.sessions} past sessions` : ""}.`);
            router.refresh();
          })
        }
      >
        <Download size={16} /> {pending ? "Loading…" : "Load it"}
      </button>
      {msg && <p className="text-[13px] text-mute">{msg}</p>}
    </div>
  );
}
