"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Sparkles } from "lucide-react";
import { saveMeal } from "@/app/actions/log";
import { estimateMacros } from "@/app/actions/macros";
import { PhotoPicker, PrivacyToggle, blobToBase64, localNow, shrinkImage, uploadPhoto, usePhoto } from "@/components/form-bits";
import type { MealSlot } from "@/lib/types";

const SLOTS: MealSlot[] = ["breakfast", "lunch", "dinner", "snack"];

export function MealForm({ initialSlot, initialWhen, returnTo }: { initialSlot: MealSlot; initialWhen?: string; returnTo?: string }) {
  const router = useRouter();
  const [slot, setSlot] = useState<MealSlot>(initialSlot);
  const [title, setTitle] = useState("");
  const [notes, setNotes] = useState("");
  const [m, setM] = useState({ kcal: "", protein_g: "", carbs_g: "", fat_g: "" });
  const [estimated, setEstimated] = useState(false);
  const [estimateNote, setEstimateNote] = useState<string | null>(null);
  const [when, setWhen] = useState(() => initialWhen ?? localNow());
  const [isPrivate, setPrivate] = useState(false);
  const photo = usePhoto();
  const [estimating, startEstimate] = useTransition();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const setField = (k: keyof typeof m, v: string) => {
    setM({ ...m, [k]: v });
    setEstimated(false);
  };

  const estimate = () =>
    startEstimate(async () => {
      setError(null);
      const blob = photo.file ? await shrinkImage(photo.file, 1024) : null;
      const r = await estimateMacros({
        imageBase64: blob ? await blobToBase64(blob) : undefined,
        mediaType: "image/jpeg",
        description: [title, notes].filter(Boolean).join(". "),
      });
      if ("error" in r && r.error) return setError(r.error);
      if ("estimate" in r && r.estimate) {
        const e = r.estimate;
        setM({ kcal: String(e.kcal), protein_g: String(e.protein_g), carbs_g: String(e.carbs_g), fat_g: String(e.fat_g) });
        if (!title) setTitle(e.dish);
        setEstimated(true);
        setEstimateNote(`${e.note} (${e.confidence} confidence)`);
      }
    });

  return (
    <form
      className="space-y-4 px-4 pb-6"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          setError(null);
          try {
            const photo_path = photo.file ? await uploadPhoto(await shrinkImage(photo.file)) : null;
            const r = await saveMeal({
              title: title || slot[0]!.toUpperCase() + slot.slice(1),
              notes,
              is_private: isPrivate,
              performed_at: new Date(when).toISOString(),
              photo_path,
              meal: slot,
              kcal: Number(m.kcal) || 0,
              protein_g: Number(m.protein_g) || 0,
              carbs_g: Number(m.carbs_g) || 0,
              fat_g: Number(m.fat_g) || 0,
              estimated,
            });
            if ("error" in r) return setError(r.error);
            router.push(returnTo ?? `/activity/${r.id}`);
          } catch (err) {
            setError((err as Error).message);
          }
        });
      }}
    >
      <div className="grid grid-cols-4 gap-1 rounded-full bg-raised p-1">
        {SLOTS.map((s) => (
          <button key={s} type="button" onClick={() => setSlot(s)} className={`h-10 rounded-full text-[13px] font-semibold capitalize ${slot === s ? "bg-meal text-bg" : "text-mute"}`}>
            {s}
          </button>
        ))}
      </div>

      <PhotoPicker label={`Add a photo of your ${slot}`} preview={photo.preview} onPick={photo.pick} onClear={photo.clear} />

      <div className="card space-y-3 p-4">
        <input className="field" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="What is it? e.g. Poke bowl from Ahi" />
        <textarea className="field min-h-16" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="A little note" />
      </div>

      <div className="card space-y-3 p-4">
        <div className="flex items-center justify-between">
          <h3 className="text-[13px] font-semibold text-mute">Macros</h3>
          <button
            type="button"
            onClick={estimate}
            disabled={estimating || (!photo.file && !title.trim() && !notes.trim())}
            className="flex h-9 items-center gap-1.5 rounded-full bg-meal/15 px-3 text-[13px] font-semibold text-meal disabled:opacity-40"
          >
            <Sparkles size={15} /> {estimating ? "Estimating…" : "Estimate for me"}
          </button>
        </div>
        <div className="grid grid-cols-4 gap-2">
          {(
            [
              ["kcal", "kcal"],
              ["protein_g", "Protein g"],
              ["carbs_g", "Carbs g"],
              ["fat_g", "Fat g"],
            ] as const
          ).map(([k, label]) => (
            <label key={k} className="text-[11px] text-mute">
              {label}
              <input className="field tabular mt-1 px-2 text-center" inputMode="numeric" value={m[k]} onChange={(e) => setField(k, e.target.value)} placeholder="0" />
            </label>
          ))}
        </div>
        {estimated && estimateNote && <p className="text-[12px] text-mute">AI estimate: {estimateNote}. You can edit the numbers.</p>}
        <label className="block text-[12px] text-mute">
          When
          <input type="datetime-local" className="field mt-1" value={when} onChange={(e) => setWhen(e.target.value)} />
        </label>
      </div>

      <PrivacyToggle value={isPrivate} onChange={setPrivate} />
      {error && <p className="rounded-xl bg-danger/15 px-4 py-3 text-[14px] text-danger">{error}</p>}
      <button className="btn btn-primary w-full text-[17px]" style={{ background: "var(--color-meal)" }} disabled={pending}>
        {pending ? "Posting…" : "Post"}
      </button>
    </form>
  );
}
