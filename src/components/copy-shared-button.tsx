"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { copySharedTemplate } from "@/app/actions/share";

export function CopySharedButton({ shareId, copiedId }: { shareId: string; copiedId: string | null }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  if (copiedId) {
    return <button className="btn btn-ghost w-full" onClick={() => router.push(`/log/templates/${copiedId}`)}>Open your copy</button>;
  }
  return (
    <>
      <button
        className="btn btn-primary w-full"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const r = await copySharedTemplate(shareId);
            if ("error" in r) return setError(r.error);
            router.push(`/log/templates/${r.id}`);
          })
        }
      >
        {pending ? "Adding…" : "Add to my workouts"}
      </button>
      {error && <p className="text-[13px] text-danger">{error}</p>}
    </>
  );
}
