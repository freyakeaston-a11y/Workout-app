"use client";
import { useEffect } from "react";

export function RegisterSW() {
  useEffect(() => {
    document.cookie = `tzo=${new Date().getTimezoneOffset()}; path=/; max-age=31536000; samesite=lax`;
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
  }, []);
  return null;
}
