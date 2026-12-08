"use client";
import { useState, useTransition } from "react";
import { ArrowUp, X } from "lucide-react";
import { addComment, deleteComment } from "@/app/actions/social";
import { Avatar } from "@/components/avatar";
import { timeAgo } from "@/lib/format";

type C = { id: string; user_id: string; body: string; created_at: string; author: string };

export function Comments({ activityId, me, owner, comments }: { activityId: string; me: string; owner: string; comments: C[] }) {
  const [text, setText] = useState("");
  const [pending, start] = useTransition();
  return (
    <section id="comments" className="card p-4">
      <h3 className="mb-3 text-[13px] font-semibold text-mute">Comments</h3>
      {comments.length === 0 && <p className="mb-3 text-[15px] text-mute">No comments yet. Say something nice.</p>}
      <ul className="space-y-4">
        {comments.map((c) => (
          <li key={c.id} className="flex gap-3">
            <Avatar name={c.author} size={32} seed={c.user_id} />
            <div className="min-w-0 flex-1">
              <div className="flex items-baseline gap-2 text-[13px]">
                <span className="font-semibold">{c.user_id === me ? "You" : c.author}</span>
                <span className="text-mute">{timeAgo(c.created_at)}</span>
              </div>
              <p className="text-[15px] break-words whitespace-pre-wrap">{c.body}</p>
            </div>
            {(c.user_id === me || owner === me) && (
              <button aria-label="Delete comment" onClick={() => start(() => deleteComment(c.id, activityId))} className="h-8 w-8 shrink-0 text-mute">
                <X size={16} className="mx-auto" />
              </button>
            )}
          </li>
        ))}
      </ul>
      <form
        className="mt-4 flex items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          const body = text;
          setText("");
          start(() => addComment(activityId, body));
        }}
      >
        <textarea className="field min-h-12 flex-1 resize-none" rows={1} placeholder="Add a comment" value={text} onChange={(e) => setText(e.target.value)} maxLength={1000} />
        <button aria-label="Send" disabled={!text.trim() || pending} className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-accent text-accent-ink disabled:opacity-40">
          <ArrowUp size={20} strokeWidth={2.6} />
        </button>
      </form>
    </section>
  );
}
