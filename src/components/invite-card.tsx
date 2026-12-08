"use client";
import { useState } from "react";
import { Copy, Share } from "lucide-react";

export function InviteCard({ username }: { username: string }) {
  const [copied, setCopied] = useState(false);
  const text = () => `Join me on Pulse so we can see each other's workouts: ${window.location.origin}  (my username is @${username})`;
  return (
    <section className="card space-y-3 p-4">
      <h2 className="font-display text-[18px] font-bold">Invite friends</h2>
      <p className="text-[14px] text-mute">Send them the link. Once they sign up, they can find you as <span className="font-semibold text-ink">@{username}</span>.</p>
      <div className="flex gap-2">
        <button
          className="btn btn-ghost flex-1"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(text());
              setCopied(true);
              setTimeout(() => setCopied(false), 2000);
            } catch {}
          }}
        >
          <Copy size={16} /> {copied ? "Copied" : "Copy invite"}
        </button>
        <button
          className="btn btn-primary flex-1"
          onClick={async () => {
            try {
              if (navigator.share) await navigator.share({ title: "Pulse", text: text() });
              else await navigator.clipboard.writeText(text());
            } catch {}
          }}
        >
          <Share size={16} /> Share
        </button>
      </div>
    </section>
  );
}
