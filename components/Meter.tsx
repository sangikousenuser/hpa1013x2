"use client";

// 「空 ＋ 髪」の合計を、2026 の目盛りがついた半円のゲージで示す。
// 針と数字は今の値から新しい値へ動く。読み上げには最終的な値を使う。

import { useCountUp } from "./useCountUp";

const MIN = 1940;
const MAX = 2060;
const CX = 161;
const CY = 150;
const R = 130;

function point(value: number, r = R) {
  const t = (Math.min(MAX, Math.max(MIN, value)) - MIN) / (MAX - MIN);
  const theta = Math.PI * (1 - t);
  return { x: CX + r * Math.cos(theta), y: CY - r * Math.sin(theta) };
}

export function Meter({ total, gap, score }: { total: number; gap: number; score: number }) {
  const shown = useCountUp(total, MIN, 1100);
  const shownScore = useCountUp(score, 0, 1100);
  const shownGap = shown - 2026;
  const start = point(MIN);
  const end = point(MAX);
  const knob = point(shown);
  const tickIn = point(2026, 112);
  const tickOut = point(2026, 148);
  const label = point(2026, 160);
  const reached = gap >= 0;
  const shownReached = shownGap >= 0;
  const color = shownReached ? "var(--high)" : "var(--low)";

  return (
    <svg className={shownReached ? "meter is-reached" : "meter"} viewBox="0 0 322 172" role="img" aria-label={`合計 ${total} hPa。${reached ? "目標の 2026 を達成" : `2026 まであと ${-gap} hPa`}。100 点中 ${score} 点`}>
      <defs>
        <linearGradient id="meter-low" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#e2620e" />
          <stop offset="1" stopColor="#ffb340" />
        </linearGradient>
        <linearGradient id="meter-high" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#5ac8fa" />
          <stop offset="1" stopColor="#007aff" />
        </linearGradient>
      </defs>
      <path d={`M${start.x} ${start.y} A${R} ${R} 0 0 1 ${end.x} ${end.y}`} className="meter-track" />
      <path
        d={`M${start.x} ${start.y} A${R} ${R} 0 0 1 ${knob.x.toFixed(1)} ${knob.y.toFixed(1)}`}
        className="meter-progress"
        stroke={shownReached ? "url(#meter-high)" : "url(#meter-low)"}
      />
      <line x1={tickIn.x} y1={tickIn.y} x2={tickOut.x} y2={tickOut.y} className="meter-target" />
      <text x={label.x + 4} y={label.y} className="meter-target-label">2026</text>
      <circle cx={knob.x} cy={knob.y} r="9" className="meter-glow" fill={color} />
      <circle cx={knob.x} cy={knob.y} r="9" className="meter-knob" stroke={color} />
      <text x={CX} y="96" textAnchor="middle" className="meter-caption">{shownReached ? "目標 2026" : "2026 まで"}</text>
      <text x={CX} y="130" textAnchor="middle" className="meter-value">{shownReached ? "達成" : `あと ${-shownGap} hPa`}</text>
      <text x={CX} y="156" textAnchor="middle" className="meter-caption">{shownScore} 点 / 100 点</text>
      <text x={start.x + 3} y="170" textAnchor="middle" className="meter-small">{MIN}</text>
      <text x={end.x - 3} y="170" textAnchor="middle" className="meter-small">{MAX}</text>
    </svg>
  );
}
