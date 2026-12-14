"use client";
import { useTransition } from "react";
import { ArchiveRestore } from "lucide-react";
import { archiveTemplate } from "@/app/actions/plan";
import { archiveSavedMeal } from "@/app/actions/food";

export function ArchiveButton({ kind, id, archived, label }: { kind: "workout" | "meal"; id: string; archived: boolean; label?: string }) {
  const [pending, start] = useTransition();
  return (
    <button
      disabled={pending}
      onClick={() => start(() => (kind === "workout" ? archiveTemplate(id, !archived) : archiveSavedMeal(id, !archived)))}
      className={archived ? "flex h-9 items-center gap-1.5 rounded-full bg-raised px-3 text-[13px] font-semibold" : "btn btn-ghost min-h-10 text-[14px]"}
    >
      {archived && <ArchiveRestore size={15} />}
      {pending ? "…" : (label ?? (archived ? "Restore" : "Archive"))}
    </button>
  );
}
