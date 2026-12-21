"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Bookmark, BookmarkPlus, Check, Sparkles } from "lucide-react";
import { saveMeal } from "@/app/actions/log";
import { saveSavedMeal, shareMeal } from "@/app/actions/food";
import { estimateMacros } from "@/app/actions/macros";
import { PhotoPicker, PrivacyToggle, blobToBase64, localNow, shrinkImage, uploadPhoto, usePhoto } from "@/components/form-bits";
import type { MealSlot } from "@/lib/types";

const SLOTS: MealSlot[] = ["breakfast", "lunch", "dinner", "snack"];

type Saved = { id: string; name: string; kcal: number; protein_g: number; carbs_g: number; fat_g: number; fibre_g?: number };

export function MealForm({ initialSlot, initialTitle, initialWhen, returnTo, saved = [], friends = [], defaultPrivate = false }: { initialSlot: MealSlot; initialTitle?: string; initialWhen?: string; returnTo?: string; saved?: Saved[]; friends?: { id: string; display_name: string }[]; defaultPrivate?: boolean }) {
  const router = useRouter();
  const [slot, setSlot] = useState<MealSlot>(initialSlot);
  const [title, setTitle] = useState(initialTitle ?? "");
  const [notes, setNotes] = useState("");
  // Opened as "Coffee" (from the + menu) and you have a saved meal by that name: start with it picked.
  const match = initialTitle ? saved.find((x) => x.name.toLowerCase() === initialTitle.toLowerCase()) : undefined;
  const [m, setM] = useState(match ? { kcal: String(match.kcal), protein_g: String(match.protein_g), carbs_g: String(match.carbs_g), fat_g: String(match.fat_g), fibre_g: String(match.fibre_g ?? 0) } : { kcal: "", protein_g: "", carbs_g: "", fat_g: "", fibre_g: "" });
  const [estimated, setEstimated] = useState(false);
  const [estimateNote, setEstimateNote] = useState<string | null>(null);
  const [when, setWhen] = useState(() => initialWhen ?? localNow());
  const [isPrivate, setPrivate] = useState(defaultPrivate);
  const [picked, setPicked] = useState<string | null>(match?.id ?? null);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [savingMeal, startSaving] = useTransition();
  const [shareWith, setShareWith] = useState<string[]>([]);
  const photo = usePhoto();
  const [estimating, startEstimate] = useTransition();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const setField = (k: keyof typeof m, v: string) => {
    setM({ ...m, [k]: v });
    setEstimated(false);
  };

  const pick = (s: Saved) => {
    if (picked === s.id) {
      setPicked(null);
      return;
    }
    setPicked(s.id);
    setTitle(s.name);
    setM({ kcal: String(s.kcal), protein_g: String(s.protein_g), carbs_g: String(s.carbs_g), fat_g: String(s.fat_g), fibre_g: String(s.fibre_g ?? 0) });
    setEstimated(false);
    setSavedMsg(null);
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
        setM({ kcal: String(e.kcal), protein_g: String(e.protein_g), carbs_g: String(e.carbs_g), fat_g: String(e.fat_g), fibre_g: String(e.fibre_g ?? 0) });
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
              fibre_g: Number(m.fibre_g) || 0,
              estimated,
            });
            if ("error" in r) return setError(r.error);
            if (shareWith.length) await shareMeal(r.id, shareWith);
            router.push(returnTo ?? `/activity/${r.id}`);
          } catch (err) {
            setError((err as Error).message);
          }
        });
      }}
    >
      <div className="grid grid-cols-4 gap-1 bg-raised p-1">
        {SLOTS.map((s) => (
          <button key={s} type="button" onClick={() => setSlot(s)} className={`h-10 text-[13px] font-semibold capitalize ${slot === s ? "bg-meal text-bg" : "text-mute"}`}>
            {s}
          </button>
        ))}
      </div>

      <div className="space-y-2">
        <div className="flex items-center gap-1.5 text-[13px] font-semibold text-mute">
          <Bookmark size={14} /> Your saved meals
        </div>
        {saved.length === 0 ? (
          <p className="text-[13px] text-mute">None yet. Tick &quot;Save as a meal&quot; below, or add them on your profile.</p>
        ) : (
          <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4">
            {saved.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => pick(s)}
                className={`shrink-0 rounded-lg border px-3 py-2 text-left ${picked === s.id ? "border-accent bg-accent/15" : "border-line bg-card"}`}
              >
                <span className="block max-w-36 truncate text-[14px] font-semibold">{s.name}</span>
                <span className="tabular block text-[12px] text-mute">{s.kcal} kcal · P {s.protein_g}</span>
              </button>
            ))}
          </div>
        )}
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
            className="flex h-9 items-center gap-1.5 bg-meal/15 px-3 text-[13px] font-semibold text-meal disabled:opacity-40"
          >
            <Sparkles size={15} /> {estimating ? "Estimating…" : "Estimate for me"}
          </button>
        </div>
        <div className="grid grid-cols-5 gap-1.5">
          {(
            [
              ["kcal", "kcal"],
              ["protein_g", "Protein g"],
              ["carbs_g", "Carbs g"],
              ["fat_g", "Fat g"],
              ["fibre_g", "Fibre g"],
            ] as const
          ).map(([k, label]) => (
            <label key={k} className="text-[11px] text-mute">
              {label}
              <input className="field tabular mt-1 px-2 text-center" inputMode="numeric" value={m[k]} onChange={(e) => setField(k, e.target.value)} placeholder="0" />
            </label>
          ))}
        </div>
        {estimated && estimateNote && <p className="text-[12px] text-mute">AI estimate: {estimateNote}. You can edit the numbers.</p>}
        {!picked && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={savingMeal || !!savedMsg?.startsWith("Saved") || !title.trim()}
              onClick={() =>
                startSaving(async () => {
                  const r = await saveSavedMeal({ name: title, kcal: m.kcal, protein_g: m.protein_g, carbs_g: m.carbs_g, fat_g: m.fat_g, fibre_g: m.fibre_g });
                  setSavedMsg("error" in r && r.error ? r.error : "Saved to your meals");
                })
              }
              className="flex h-8 items-center gap-1.5 border border-line px-3 text-[12px] font-semibold text-mute disabled:opacity-50"
            >
              {savedMsg?.startsWith("Saved") ? <Check size={14} className="text-accent" /> : <BookmarkPlus size={14} />}
              {savingMeal ? "Saving…" : savedMsg?.startsWith("Saved") ? "Saved to your meals" : "Save to my meals"}
            </button>
            {!title.trim() && <span className="text-[11px] text-mute">Name it first</span>}
            {savedMsg && !savedMsg.startsWith("Saved") && <span className="text-[11px] text-danger">{savedMsg}</span>}
          </div>
        )}
        <label className="block text-[12px] text-mute">
          When
          <input type="datetime-local" className="field mt-1" value={when} onChange={(e) => setWhen(e.target.value)} />
        </label>
      </div>

      {friends.length > 0 && (
        <div className="space-y-2">
          <div className="text-[13px] font-semibold text-mute">Ate this with someone? Add it to their day too</div>
          <div className="flex flex-wrap gap-2">
            {friends.map((f) => {
              const on = shareWith.includes(f.id);
              return (
                <button
                  key={f.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setShareWith((xs) => (on ? xs.filter((x) => x !== f.id) : [...xs, f.id]))}
                  className={`flex h-9 items-center gap-1.5 rounded-lg border px-3 text-[13px] font-semibold ${on ? "border-accent bg-accent/15 text-ink" : "border-line text-mute"}`}
                >
                  {on && <Check size={14} />} {f.display_name}
                </button>
              );
            })}
          </div>
        </div>
      )}
      <PrivacyToggle value={isPrivate} onChange={setPrivate} />
      {error && <p className="rounded-xl bg-danger/15 px-4 py-3 text-[14px] text-danger">{error}</p>}
      <button className="btn btn-primary w-full text-[17px]" style={{ background: "var(--color-meal)" }} disabled={pending}>
        {pending ? "Posting…" : "Post"}
      </button>
    </form>
  );
}
