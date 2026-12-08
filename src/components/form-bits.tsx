"use client";
import { useRef, useState } from "react";
import { Camera, Globe, Lock, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

export function PrivacyToggle({ value, onChange }: { value: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="grid grid-cols-2 gap-1 rounded-full bg-raised p-1">
      {[
        { v: false, label: "Friends", icon: Globe },
        { v: true, label: "Only me", icon: Lock },
      ].map(({ v, label, icon: Icon }) => (
        <button
          key={label}
          type="button"
          onClick={() => onChange(v)}
          aria-pressed={value === v}
          className={`flex h-10 items-center justify-center gap-2 rounded-full text-[14px] font-semibold transition ${value === v ? "bg-ink text-bg" : "text-mute"}`}
        >
          <Icon size={16} /> {label}
        </button>
      ))}
    </div>
  );
}

/** Shrinks a photo on the phone before upload: max 1600px, JPEG. */
export async function shrinkImage(file: File, max = 1600): Promise<Blob> {
  const bitmap = await createImageBitmap(file).catch(() => null);
  if (!bitmap) return file;
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve) => canvas.toBlob((b) => resolve(b ?? file), "image/jpeg", 0.85));
}

export function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(",")[1] ?? "");
    r.onerror = reject;
    r.readAsDataURL(blob);
  });
}

/** Uploads to the private photos bucket under the user's folder. Returns the storage path. */
export async function uploadPhoto(blob: Blob) {
  const supabase = createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) throw new Error("Not signed in");
  const path = `${data.user.id}/${crypto.randomUUID()}.jpg`;
  const { error } = await supabase.storage.from("photos").upload(path, blob, { contentType: "image/jpeg" });
  if (error) throw new Error(error.message);
  return path;
}

export function PhotoPicker({ label, onPick, onClear, preview }: { label: string; onPick: (file: File) => void; onClear: () => void; preview: string | null }) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <div>
      <input ref={ref} type="file" accept="image/*" className="hidden" onChange={(e) => e.target.files?.[0] && onPick(e.target.files[0])} />
      {preview ? (
        <div className="relative overflow-hidden rounded-2xl">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={preview} alt="" className="aspect-[4/3] w-full object-cover" />
          <button type="button" aria-label="Remove photo" onClick={onClear} className="absolute top-2 right-2 flex h-9 w-9 items-center justify-center rounded-full bg-black/60 text-white">
            <X size={18} />
          </button>
        </div>
      ) : (
        <button type="button" onClick={() => ref.current?.click()} className="flex aspect-[4/3] w-full flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-line text-mute">
          <Camera size={26} />
          <span className="text-[14px] font-semibold">{label}</span>
        </button>
      )}
    </div>
  );
}

export function usePhoto() {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  return {
    file,
    preview,
    pick(f: File) {
      setFile(f);
      setPreview(URL.createObjectURL(f));
    },
    clear() {
      setFile(null);
      setPreview(null);
    },
  };
}

export function Toast({ text }: { text: string | null }) {
  if (!text) return null;
  return <p className="rounded-xl bg-raised px-4 py-3 text-[14px]">{text}</p>;
}

/** "YYYY-MM-DDTHH:mm" in local time, for datetime-local inputs. */
export function localNow() {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}
