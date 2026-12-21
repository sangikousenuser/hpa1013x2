"use client";

// 2026 を達成した日のカレンダー。予報で届いた日は実線、対策で届いた日は破線、実際の髪（今夜の髪）で届いた日は塗りで示す。

import { monthGrid, streak, type AchieveLog } from "@/lib/achieve";
import { Sheet } from "./Sheet";

const LABEL = { forecast: "予報で達成", care: "対策で達成", actual: "「今夜の髪」で達成" };
const WEEK = ["日", "月", "火", "水", "木", "金", "土"];

export function AchieveSheet({ log, today, open, onClose }: { log: AchieveLog; today: string; open: boolean; onClose: () => void }) {
  const [y, m] = today.split("-").map(Number);
  const cells = monthGrid(y, m);
  const days = Object.keys(log).length;
  const actual = Object.values(log).filter((k) => k === "actual").length;

  return (
    <Sheet title="2026 達成の記録" open={open} onClose={onClose}>
      <p className="achieve-sum">
        <span>
          <b>{streak(log, today)}</b>日連続
        </span>
        <span>
          <b>{days}</b>日達成
        </span>
        <span>
          <b>{actual}</b>日は「今夜の髪」で達成
        </span>
      </p>
      <h3 className="sheet-sub">
        {y}年{m}月
      </h3>
      <div className="calendar">
        {WEEK.map((w) => (
          <span key={w} className="calendar-week" aria-hidden="true">
            {w}
          </span>
        ))}
        {cells.map((d, i) =>
          d === null ? (
            <span key={`e${i}`} />
          ) : (
            <span
              key={d}
              className={["calendar-day", log[d] && `is-${log[d]}`, d === today && "is-today"].filter(Boolean).join(" ")}
            >
              {Number(d.slice(8))}
              {log[d] && <span className="sr-only">日、{LABEL[log[d]]}</span>}
            </span>
          ),
        )}
      </div>
      <p className="sheet-note calendar-legend">
        {Object.entries(LABEL).map(([kind, label]) => (
          <span key={kind}>
            <span className={`calendar-day is-${kind} legend`} aria-hidden="true" /> {label}
          </span>
        ))}
      </p>
      <p className="sheet-note">空と髪の合計が 2026（= 2 × 1013）以上の日を数えます。デモの天気は記録に含めません。</p>
    </Sheet>
  );
}
