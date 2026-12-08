"use client";
import { useEffect, useState } from "react";
import { BellRing } from "lucide-react";
import { savePushSubscription } from "@/app/actions/social";

function urlBase64ToUint8Array(base64: string) {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)));
}

export function PushToggle({ vapidKey }: { vapidKey: string }) {
  const [state, setState] = useState<"loading" | "unsupported" | "needs-install" | "off" | "on" | "denied">("loading");

  useEffect(() => {
    const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone;
    const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
    if (!("serviceWorker" in navigator) || !("PushManager" in window)) return setState(ios && !standalone ? "needs-install" : "unsupported");
    if (Notification.permission === "denied") return setState("denied");
    navigator.serviceWorker.ready.then(async (reg) => setState((await reg.pushManager.getSubscription()) ? "on" : "off"));
  }, []);

  async function enable() {
    if (!vapidKey) return alertish("Push isn't set up on the server yet (missing VAPID keys).");
    const perm = await Notification.requestPermission();
    if (perm !== "granted") return setState("denied");
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(vapidKey) });
    const json = sub.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } };
    await savePushSubscription(json);
    setState("on");
  }
  const [note, setNote] = useState<string | null>(null);
  function alertish(t: string) {
    setNote(t);
  }

  return (
    <div className="card space-y-2 p-4">
      <div className="flex items-center gap-3">
        <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-accent/15 text-accent"><BellRing size={18} /></span>
        <div className="min-w-0 flex-1">
          <div className="font-semibold">Phone notifications</div>
          <div className="text-[13px] text-mute">
            {state === "on" && "On for this phone. Choose who on the Friends tab."}
            {state === "off" && "Get a ping when friends you've belled post."}
            {state === "denied" && "Blocked. Turn them on in your phone's settings."}
            {state === "needs-install" && "On iPhone: tap Share, then Add to Home Screen, and open Pulse from there."}
            {state === "unsupported" && "This browser can't do push notifications."}
            {state === "loading" && "Checking…"}
          </div>
        </div>
        {state === "off" && <button onClick={enable} className="h-10 rounded-full bg-accent px-4 text-[14px] font-bold text-accent-ink">Turn on</button>}
      </div>
      {note && <p className="text-[13px] text-mute">{note}</p>}
    </div>
  );
}
