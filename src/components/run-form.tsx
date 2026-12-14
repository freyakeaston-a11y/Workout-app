"use client";
import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { saveRun } from "@/app/actions/log";
import { PhotoPicker, PrivacyToggle, localNow, shrinkImage, uploadPhoto, usePhoto } from "@/components/form-bits";
import { duration, pacePerKm, parseDuration } from "@/lib/format";

export function RunForm({ defaultPrivate = false }: { defaultPrivate?: boolean }) {
  const router = useRouter();
  const [title, setTitle] = useState("Run");
  const [km, setKm] = useState("");
  const [time, setTime] = useState("");
  const [splits, setSplits] = useState<string[]>([]);
  const [route, setRoute] = useState("");
  const [notes, setNotes] = useState("");
  const [when, setWhen] = useState(localNow);
  const [isPrivate, setPrivate] = useState(defaultPrivate);
  const photo = usePhoto();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const distance = Number(km.replace(",", "."));
  const seconds = parseDuration(time);
  const valid = distance > 0 && seconds > 0;
  const fullKms = Math.floor(distance || 0);
  const splitCount = Math.min(fullKms, 60);

  // Keep one split box per full km.
  const shown = useMemo(() => Array.from({ length: splitCount }, (_, i) => splits[i] ?? ""), [splitCount, splits]);

  return (
    <form
      className="space-y-4 px-4 pb-6"
      onSubmit={(e) => {
        e.preventDefault();
        if (!valid) return setError("Add distance and time, like 5.2 km and 27:30.");
        const splitSecs = shown.map(parseDuration);
        if (splitSecs.some((s, i) => shown[i] && isNaN(s))) return setError("Write splits like 5:12.");
        start(async () => {
          setError(null);
          try {
            const photo_path = photo.file ? await uploadPhoto(await shrinkImage(photo.file)) : null;
            const r = await saveRun({
              title,
              notes,
              is_private: isPrivate,
              performed_at: new Date(when).toISOString(),
              photo_path,
              distance_km: distance,
              duration_s: seconds,
              splits_s: splitSecs.filter((s) => !isNaN(s)),
              route_note: route,
            });
            if ("error" in r) return setError(r.error);
            router.push(`/activity/${r.id}`);
          } catch (err) {
            setError((err as Error).message);
          }
        });
      }}
    >
      <div className="card grid grid-cols-2 gap-3 p-4">
        <label className="text-[12px] text-mute">
          Distance (km)
          <input className="field font-display tabular mt-1 text-[22px] font-bold" inputMode="decimal" placeholder="5.00" value={km} onChange={(e) => setKm(e.target.value)} />
        </label>
        <label className="text-[12px] text-mute">
          Time (h:mm:ss)
          <input className="field font-display tabular mt-1 text-[22px] font-bold" inputMode="numeric" placeholder="27:30" value={time} onChange={(e) => setTime(e.target.value)} />
        </label>
        <div className="col-span-2 flex items-baseline justify-between pt-1">
          <span className="text-[13px] text-mute">Average pace</span>
          <span className="font-display tabular text-[20px] font-bold text-run">{valid ? pacePerKm(seconds, distance) : "–"}</span>
        </div>
      </div>

      {splitCount > 0 && (
        <div className="card p-4">
          <div className="mb-2 flex items-baseline justify-between">
            <h3 className="text-[13px] font-semibold text-mute">Splits per km (optional)</h3>
            {valid && (
              <button type="button" className="text-[13px] font-semibold text-run" onClick={() => setSplits(Array.from({ length: splitCount }, () => duration(seconds / distance)))}>
                Fill with average
              </button>
            )}
          </div>
          <div className="grid grid-cols-3 gap-2">
            {shown.map((s, i) => (
              <label key={i} className="text-[11px] text-mute">
                km {i + 1}
                <input
                  className="field tabular mt-1 text-center"
                  inputMode="numeric"
                  placeholder="5:15"
                  value={s}
                  onChange={(e) => setSplits((cur) => {
                    const next = Array.from({ length: splitCount }, (_, j) => cur[j] ?? "");
                    next[i] = e.target.value;
                    return next;
                  })}
                />
              </label>
            ))}
          </div>
        </div>
      )}

      <div className="card space-y-3 p-4">
        <input className="field" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Title" />
        <input className="field" value={route} onChange={(e) => setRoute(e.target.value)} placeholder="Where did you run? e.g. Hyde Park loop" />
        <textarea className="field min-h-20" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Notes" />
        <label className="block text-[12px] text-mute">
          When
          <input type="datetime-local" className="field mt-1" value={when} onChange={(e) => setWhen(e.target.value)} />
        </label>
      </div>

      <PhotoPicker label="Add a picture of your route" preview={photo.preview} onPick={photo.pick} onClear={photo.clear} />
      <PrivacyToggle value={isPrivate} onChange={setPrivate} />
      {error && <p className="rounded-xl bg-danger/15 px-4 py-3 text-[14px] text-danger">{error}</p>}
      <button className="btn btn-primary w-full text-[17px]" style={{ background: "var(--color-run)" }} disabled={pending}>
        {pending ? "Saving…" : "Save run"}
      </button>
    </form>
  );
}
