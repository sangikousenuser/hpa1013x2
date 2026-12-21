"use client";

import { useEffect, useRef, useState } from "react";

/**
 * 数字を目標の値まで数え上げる。値が変わったら、今の表示から新しい値へ動く
 * （デモ天気を台風にすると、気圧の数字とメーターが下がっていくのが見える）。
 * 「視差効果を減らす」がオンなら動かさない。
 */
export function useCountUp(target: number, from: number, duration = 900): number {
  const [value, setValue] = useState(from);
  const current = useRef(from);

  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      current.current = target;
      setValue(target);
      return;
    }
    const start = current.current;
    const t0 = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - t0) / duration);
      const eased = 1 - (1 - t) ** 3;
      current.current = start + (target - start) * eased;
      setValue(Math.round(current.current));
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, duration]);

  return value;
}
