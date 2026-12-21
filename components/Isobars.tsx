"use client";

// 背景の 2 本の 1013 hPa 等圧線。上が空の 1013、下が髪の 1013。
// 2026 まで足りない分だけ髪の線が下にずれていて、近づくほど上がり、届くと 2 本が重なって金色になる（1013 × 2 = 2026）。

import { TARGET } from "@/lib/hpa";

/** 1 hPa あたりのずれ（px）。足りない分が大きくても画面の下のほうで止める */
const PX_PER_HPA = 3.5;
const MAX_OFFSET = "52vh";

// 1 周期 800 の波を 2 周期分。横に 1 周期ずつ流すと切れ目なく続く
const WAVE = "M0 30 Q200 4 400 30 T800 30 T1200 30 T1600 30";

function Line({ label }: { label: string }) {
  return (
    <>
      <svg className="isobar-wave" viewBox="0 0 1600 60" preserveAspectRatio="none">
        <path d={WAVE} vectorEffect="non-scaling-stroke" />
      </svg>
      <span className="isobar-label">{label}</span>
    </>
  );
}

export function Isobars({ total }: { total: number }) {
  const gap = Math.max(0, TARGET - total);
  const merged = gap === 0;
  return (
    <div
      className={merged ? "isobars is-merged" : "isobars"}
      style={{ "--isobar-off": `min(${gap * PX_PER_HPA}px, ${MAX_OFFSET})` } as React.CSSProperties}
      aria-hidden="true"
    >
      <div className="isobar is-sky">
        <Line label={merged ? "1013 × 2 = 2026" : "空 1013"} />
      </div>
      <div className="isobar is-hair">
        <Line label="髪 1013" />
      </div>
    </div>
  );
}
