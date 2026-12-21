"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { BookmarkPlus, Check, Lock, MoreHorizontal, Pencil, Trash2, Unlock } from "lucide-react";
import { deleteActivity, setActivityPrivate } from "@/app/actions/log";
import { saveLoggedMeal } from "@/app/actions/goal";

export function OwnerMenu({ id, isPrivate, editable = true, meal = false }: { id: string; isPrivate: boolean; editable?: boolean; meal?: boolean }) {
  const [open, setOpen] = useState(false);
  const [saved, setSaved] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [, start] = useTransition();
  const router = useRouter();
  return (
    <div className="relative">
      <button aria-label="More" onClick={() => setOpen(!open)} className="flex h-10 w-10 items-center justify-center bg-raised">
        <MoreHorizontal size={20} />
      </button>
      {open && (
        <div className="card absolute top-12 right-0 z-40 w-56 overflow-hidden p-1 shadow-2xl">
          {editable && (
            <Link href={`/activity/${id}/edit`} className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left active:bg-raised">
              <Pencil size={18} /> Edit details or date
            </Link>
          )}
          {meal && (
            <button
              disabled={saved}
              className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left active:bg-raised"
              onClick={() => start(async () => { const r = await saveLoggedMeal(id).catch(() => ({ error: "x" })); if (!("error" in r && r.error)) setSaved(true); })}
            >
              {saved ? <Check size={18} className="text-accent" /> : <BookmarkPlus size={18} />} {saved ? "Saved to your meals" : "Save to my meals"}
            </button>
          )}
          <button
            className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left active:bg-raised"
            onClick={() => start(async () => { await setActivityPrivate(id, !isPrivate); setOpen(false); })}
          >
            {isPrivate ? <Unlock size={18} /> : <Lock size={18} />} {isPrivate ? "Share with friends" : "Make private"}
          </button>
          <button
            className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-danger active:bg-raised"
            onClick={() => {
              if (!confirm) return setConfirm(true);
              start(async () => { await deleteActivity(id); router.replace("/"); });
            }}
          >
            <Trash2 size={18} /> {confirm ? "Tap again to delete" : "Delete"}
          </button>
        </div>
      )}
    </div>
  );
}
