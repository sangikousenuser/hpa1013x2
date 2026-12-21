"use client";

// 空と髪の合計が 2026 に届いたときの演出。紙吹雪を降らせて「2026 達成！」を出し、3 秒ほどで消える。
// 画面の操作は邪魔しない（クリックは下に通す）。「視差効果を減らす」がオンなら紙吹雪は出さない。

import { useEffect, useRef } from "react";

const COLORS = ["#007aff", "#5ac8fa", "#ffb340", "#e2620e", "#ffffff", "#ffd60a"];

export function Celebration({ show, sky, hair, onDone, confettiOnly = false }: { show: boolean; confettiOnly?: boolean; sky: number; hair: number; onDone: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!show) return;
    const timer = setTimeout(onDone, 3200);
    const c = canvas.current;
    if (!c || matchMedia("(prefers-reduced-motion: reduce)").matches) return () => clearTimeout(timer);

    const dpr = devicePixelRatio || 1;
    c.width = innerWidth * dpr;
    c.height = innerHeight * dpr;
    const ctx = c.getContext("2d")!;
    ctx.scale(dpr, dpr);
    const pieces = Array.from({ length: 140 }, () => ({
      x: innerWidth / 2 + (Math.random() - 0.5) * 80,
      y: innerHeight * 0.38,
      vx: (Math.random() - 0.5) * 11,
      vy: -Math.random() * 13 - 4,
      w: 6 + Math.random() * 6,
      h: 9 + Math.random() * 8,
      r: Math.random() * Math.PI,
      vr: (Math.random() - 0.5) * 0.3,
      color: COLORS[Math.floor(Math.random() * COLORS.length)],
    }));
    let raf = 0;
    const t0 = performance.now();
    const tick = (now: number) => {
      const t = (now - t0) / 1000;
      ctx.clearRect(0, 0, innerWidth, innerHeight);
      ctx.globalAlpha = Math.max(0, Math.min(1, 3 - t));
      for (const p of pieces) {
        p.vy += 0.32;
        p.vx *= 0.985;
        p.x += p.vx;
        p.y += p.vy;
        p.r += p.vr;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.r);
        ctx.scale(1, Math.cos(p.r * 2));
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        ctx.restore();
      }
      if (t < 3) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(timer);
    };
  }, [show, onDone]);

  if (!show) return null;
  return (
    <div className="celebration" role="status">
      <canvas ref={canvas} aria-hidden="true" />
      <p className={confettiOnly ? "sr-only" : "celebration-text"}>
        <b>2026</b>
        <span>達成！</span>
        <small>
          空 {sky} ＋ 髪 {hair}
        </small>
      </p>
    </div>
  );
}
