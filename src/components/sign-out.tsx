"use client";
import { useRouter } from "next/navigation";
import { LogOut } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

export function SignOut() {
  const router = useRouter();
  return (
    <button
      aria-label="Sign out"
      className="flex h-10 w-10 items-center justify-center rounded-full bg-raised text-mute"
      onClick={async () => {
        await createClient().auth.signOut();
        router.replace("/login");
      }}
    >
      <LogOut size={18} />
    </button>
  );
}
