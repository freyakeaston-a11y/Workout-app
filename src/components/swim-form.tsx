"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { saveSwim } from "@/app/actions/log";
import { PrivacyToggle, localNow } from "@/components/form-bits";
import { pacePer100m, parseDuration } from "@/lib/format";

const POOLS = [15, 25, 50, 33.3];

export function SwimForm({ defaultPrivate = false }: { defaultPrivate?: boolean }) {
  const router = useRouter();
  const [title, setTitle] = useState("Pool swim");
  const [pool, setPool] = useState("15");
  const [lengths, setLengths] = useState("");
  const [time, setTime] = useState("");
  const [notes, setNotes] = useState("");
  const [when, setWhen] = useState(localNow);
  const [isPrivate, setPrivate] = useState(defaultPrivate);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const poolM = Number(pool.replace(",", "."));
  const n = Number(lengths);
  const seconds = parseDuration(time);
  const meters = Math.round(poolM * n);
  const valid = poolM > 0 && n > 0 && seconds > 0;

  return (
    <form
      className="space-y-4 px-4 pb-6"
      onSubmit={(e) => {
        e.preventDefault();
        if (!valid) return setError("Add pool length, number of lengths and time.");
        start(async () => {
          try {
            const r = await saveSwim({ title, notes, is_private: isPrivate, performed_at: new Date(when).toISOString(), pool_length_m: poolM, lengths: n, duration_s: seconds });
            if ("error" in r) return setError(r.error);
            router.push(`/activity/${r.id}`);
          } catch (err) {
            setError((err as Error).message);
          }
        });
      }}
    >
      <div className="card space-y-3 p-4">
        <div>
          <div className="mb-1 text-[12px] text-mute">Pool length (m)</div>
          <div className="flex gap-2">
            {POOLS.map((p) => (
              <button
                type="button"
                key={p}
                onClick={() => setPool(String(p))}
                className={`h-11 flex-1 rounded-xl text-[15px] font-semibold ${Number(pool) === p ? "bg-swim text-bg" : "bg-raised text-mute"}`}
              >
                {p}m
              </button>
            ))}
            <input className="field w-24 text-center" inputMode="decimal" value={pool} onChange={(e) => setPool(e.target.value)} aria-label="Custom pool length" />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <label className="text-[12px] text-mute">
            Lengths
            <input className="field font-display tabular mt-1 text-[22px] font-bold" inputMode="numeric" placeholder="40" value={lengths} onChange={(e) => setLengths(e.target.value)} />
          </label>
          <label className="text-[12px] text-mute">
            Time (h:mm:ss)
            <input className="field font-display tabular mt-1 text-[22px] font-bold" inputMode="numeric" placeholder="32:00" value={time} onChange={(e) => setTime(e.target.value)} />
          </label>
        </div>
        <div className="grid grid-cols-2 gap-3 pt-1">
          <div>
            <div className="text-[12px] text-mute">Distance</div>
            <div className="font-display tabular text-[20px] font-bold text-swim">{poolM > 0 && n > 0 ? `${meters} m` : "–"}</div>
          </div>
          <div>
            <div className="text-[12px] text-mute">Pace</div>
            <div className="font-display tabular text-[20px] font-bold text-swim">{valid ? pacePer100m(seconds, meters) : "–"}</div>
          </div>
        </div>
      </div>

      <div className="card space-y-3 p-4">
        <input className="field" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Title" />
        <textarea className="field min-h-20" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Notes, e.g. 10 × 100 m intervals" />
        <label className="block text-[12px] text-mute">
          When
          <input type="datetime-local" className="field mt-1" value={when} onChange={(e) => setWhen(e.target.value)} />
        </label>
      </div>
      <PrivacyToggle value={isPrivate} onChange={setPrivate} />
      {error && <p className="rounded-xl bg-danger/15 px-4 py-3 text-[14px] text-danger">{error}</p>}
      <button className="btn btn-primary w-full text-[17px]" style={{ background: "var(--color-swim)" }} disabled={pending}>
        {pending ? "Saving…" : "Save swim"}
      </button>
    </form>
  );
}
