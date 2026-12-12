"use client";
import Link from "next/link";

export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="space-y-4 px-6 pt-16 text-center">
      <h1 className="font-display text-[26px] font-bold">Something went wrong</h1>
      <p className="text-[15px] text-mute">
        If this is a new setup, check the database SQL has been run in Supabase (SQL Editor → paste supabase/migrations/0001_init.sql → Run), and that the Supabase keys in Vercel are right.
      </p>
      {error.digest && <p className="text-[12px] text-mute">Error code: {error.digest}</p>}
      <div className="flex justify-center gap-2">
        <button className="btn btn-primary" onClick={reset}>Try again</button>
        <Link href="/" className="btn btn-ghost">Home</Link>
      </div>
    </div>
  );
}
