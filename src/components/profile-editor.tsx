"use client";
import { useRef, useState, useTransition } from "react";
import { Camera } from "lucide-react";
import { updateProfile } from "@/app/actions/social";
import { Avatar } from "@/components/avatar";
import { shrinkImage, uploadPhoto } from "@/components/form-bits";

export function ProfileEditor({ name, username, avatarUrl, seed }: { name: string; username: string; avatarUrl: string | null; seed: string }) {
  const [n, setN] = useState(name);
  const [u, setU] = useState(username);
  const [preview, setPreview] = useState(avatarUrl);
  const [editing, setEditing] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const file = useRef<HTMLInputElement>(null);

  return (
    <section className="flex items-center gap-4">
      <input
        ref={file}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (!f) return;
          setPreview(URL.createObjectURL(f));
          start(async () => {
            const path = await uploadPhoto(await shrinkImage(f, 600));
            await updateProfile({ display_name: n, username: u, avatar_path: path });
          });
        }}
      />
      <button aria-label="Change photo" onClick={() => file.current?.click()} className="relative shrink-0">
        <Avatar name={n || "?"} url={preview} size={76} seed={seed} />
        <span className="absolute -right-1 -bottom-1 flex h-7 w-7 items-center justify-center rounded-full border-2 border-bg bg-raised"><Camera size={14} /></span>
      </button>
      {editing ? (
        <form
          className="min-w-0 flex-1 space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            start(async () => {
              const r = await updateProfile({ display_name: n, username: u });
              if (r.error) setMsg(r.error);
              else { setMsg(null); setEditing(false); }
            });
          }}
        >
          <input className="field py-2" value={n} onChange={(e) => setN(e.target.value)} placeholder="Name" />
          <input className="field py-2" value={u} onChange={(e) => setU(e.target.value.toLowerCase())} placeholder="username" autoCapitalize="none" />
          {msg && <p className="text-[13px] text-danger">{msg}</p>}
          <button className="btn btn-primary min-h-10 w-full text-[14px]" disabled={pending}>Save</button>
        </form>
      ) : (
        <button className="min-w-0 flex-1 text-left" onClick={() => setEditing(true)}>
          <div className="font-display truncate text-[26px] leading-tight font-bold">{n}</div>
          <div className="text-[14px] text-mute">@{u} · Edit</div>
        </button>
      )}
    </section>
  );
}
