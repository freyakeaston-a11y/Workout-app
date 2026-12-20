"use client";
import { useEffect, useRef } from "react";

const COLORS = ["#8eaac8", "#d4977f", "#86b8ae", "#d9bc72", "#ffffff"];

/** Bursts once the first time this post scrolls into view on this phone. */
export function Confetti({ id, always = false }: { id: string; always?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const key = `confetti:${id}`;
    if (!always && localStorage.getItem(key)) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let raf = 0;
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e?.isIntersecting) return;
        io.disconnect();
        if (!always) localStorage.setItem(key, "1");
        burst(canvas, (r) => (raf = r));
      },
      { threshold: 0.4 },
    );
    io.observe(canvas);
    return () => {
      io.disconnect();
      cancelAnimationFrame(raf);
    };
  }, [id, always]);
  return <canvas ref={ref} aria-hidden className="pointer-events-none absolute inset-0 z-10 h-full w-full" />;
}

function burst(canvas: HTMLCanvasElement, setRaf: (r: number) => void) {
  const dpr = window.devicePixelRatio || 1;
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  canvas.width = w * dpr;
  canvas.height = h * dpr;
  const ctx = canvas.getContext("2d")!;
  ctx.scale(dpr, dpr);
  const parts = Array.from({ length: 90 }, () => ({
    x: w / 2 + (Math.random() - 0.5) * 40,
    y: h * 0.3,
    vx: (Math.random() - 0.5) * 9,
    vy: -Math.random() * 8 - 2,
    s: Math.random() * 5 + 3,
    r: Math.random() * Math.PI,
    vr: (Math.random() - 0.5) * 0.3,
    c: COLORS[Math.floor(Math.random() * COLORS.length)]!,
  }));
  const start = performance.now();
  const frame = (t: number) => {
    const age = t - start;
    ctx.clearRect(0, 0, w, h);
    ctx.globalAlpha = Math.max(0, 1 - age / 1800);
    for (const p of parts) {
      p.vy += 0.18;
      p.vx *= 0.99;
      p.x += p.vx;
      p.y += p.vy;
      p.r += p.vr;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.r);
      ctx.fillStyle = p.c;
      ctx.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2);
      ctx.restore();
    }
    if (age < 1800) setRaf(requestAnimationFrame(frame));
    else ctx.clearRect(0, 0, w, h);
  };
  setRaf(requestAnimationFrame(frame));
}
