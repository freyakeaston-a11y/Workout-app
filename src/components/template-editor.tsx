"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, Trash2 } from "lucide-react";
import { addTemplateExercise, deleteTemplate, moveTemplateExercise, removeTemplateExercise, renameTemplate } from "@/app/actions/plan";
import { TEMPLATE_COLORS } from "@/lib/colors";

type Item = { id: string; name: string; sets: number; reps: number; weight: number | null };

export function TemplateEditor({ templateId, name, color, items }: { templateId: string; name: string; color: string; items: Item[] }) {
  const [pending, start] = useTransition();
  const router = useRouter();
  const [ex, setEx] = useState({ name: "", sets: "3", reps: "10", weight: "" });
  const [title, setTitle] = useState(name);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const move = (i: number, dir: -1 | 1) => {
    const ids = items.map((x) => x.id);
    const j = i + dir;
    if (j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j]!, ids[i]!];
    start(() => moveTemplateExercise(templateId, ids));
  };

  return (
    <div className="space-y-5 pb-4">
      <form
        className="card space-y-3 p-4"
        onSubmit={(e) => {
          e.preventDefault();
          const w = ex.weight.trim() ? Number(ex.weight) : null;
          start(async () => {
            await addTemplateExercise(templateId, ex.name, Number(ex.sets), Number(ex.reps), w);
            setEx({ name: "", sets: ex.sets, reps: ex.reps, weight: "" });
          });
        }}
      >
        <h3 className="text-[13px] font-semibold text-mute">Add exercise</h3>
        <input className="field" placeholder="e.g. Bicep curl" value={ex.name} onChange={(e) => setEx({ ...ex, name: e.target.value })} required />
        <div className="grid grid-cols-3 gap-2">
          <label className="text-[12px] text-mute">Sets<input className="field mt-1" inputMode="numeric" value={ex.sets} onChange={(e) => setEx({ ...ex, sets: e.target.value })} /></label>
          <label className="text-[12px] text-mute">Reps<input className="field mt-1" inputMode="numeric" value={ex.reps} onChange={(e) => setEx({ ...ex, reps: e.target.value })} /></label>
          <label className="text-[12px] text-mute">kg<input className="field mt-1" inputMode="decimal" placeholder="–" value={ex.weight} onChange={(e) => setEx({ ...ex, weight: e.target.value })} /></label>
        </div>
        <button className="btn btn-ghost w-full" disabled={pending || !ex.name.trim()}>Add to workout</button>
      </form>

      {items.length > 1 && (
        <div className="card p-4">
          <h3 className="mb-2 text-[13px] font-semibold text-mute">Order and remove</h3>
          <ul className="divide-y divide-line">
            {items.map((it, i) => (
              <li key={it.id} className="flex items-center gap-1 py-1.5">
                <span className="flex-1 truncate text-[15px]">{it.name}</span>
                <button aria-label="Move up" className="h-10 w-10 text-mute disabled:opacity-30" disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp size={18} className="mx-auto" /></button>
                <button aria-label="Move down" className="h-10 w-10 text-mute disabled:opacity-30" disabled={i === items.length - 1} onClick={() => move(i, 1)}><ArrowDown size={18} className="mx-auto" /></button>
                <button aria-label="Remove" className="h-10 w-10 text-danger" onClick={() => start(() => removeTemplateExercise(it.id, templateId))}><Trash2 size={18} className="mx-auto" /></button>
              </li>
            ))}
          </ul>
        </div>
      )}
      {items.length === 1 && (
        <button className="text-[14px] text-danger" onClick={() => start(() => removeTemplateExercise(items[0]!.id, templateId))}>Remove {items[0]!.name}</button>
      )}

      <div className="card space-y-3 p-4">
        <h3 className="text-[13px] font-semibold text-mute">Name and colour</h3>
        <input className="field" value={title} onChange={(e) => setTitle(e.target.value)} onBlur={() => title.trim() && title !== name && start(() => renameTemplate(templateId, title, color))} />
        <div className="flex gap-3">
          {Object.entries(TEMPLATE_COLORS).map(([key, hex]) => (
            <button
              key={key}
              aria-label={key}
              onClick={() => start(() => renameTemplate(templateId, title || name, key))}
              className="h-9 w-9 rounded-full"
              style={{ background: hex, boxShadow: key === color ? `0 0 0 3px var(--color-bg), 0 0 0 5px ${hex}` : undefined }}
            />
          ))}
        </div>
      </div>

      <button
        className="w-full py-3 text-[15px] text-danger"
        onClick={() => {
          if (!confirmDelete) return setConfirmDelete(true);
          start(async () => {
            await deleteTemplate(templateId);
            router.replace("/log");
          });
        }}
      >
        {confirmDelete ? "Tap again to delete this workout" : "Delete workout"}
      </button>
    </div>
  );
}
