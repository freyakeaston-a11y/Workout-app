"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { createTemplate } from "@/app/actions/plan";

export function NewTemplateButton() {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();
  if (!open) {
    return (
      <button onClick={() => setOpen(true)} className="flex min-h-[104px] flex-col items-center justify-center gap-2 rounded-[22px] border border-dashed border-line text-mute active:scale-[0.98]">
        <Plus size={22} />
        <span className="text-[14px] font-semibold">New workout</span>
      </button>
    );
  }
  return (
    <form
      className="card flex flex-col gap-2 p-3"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const r = await createTemplate(name);
          if ("error" in r) return setError(r.error);
          router.push(`/log/templates/${r.id}`);
        });
      }}
    >
      <input autoFocus className="field" placeholder="Arms, Legs, Push…" value={name} onChange={(e) => setName(e.target.value)} />
      <button className="btn btn-primary min-h-10 text-[14px]" disabled={!name.trim() || pending}>Create</button>
      {error && <p className="text-[12px] text-danger">{error}</p>}
    </form>
  );
}
