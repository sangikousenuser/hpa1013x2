"use client";

import { useEffect, useState } from "react";
import type { Length } from "@/lib/hpa";
import { loadWakeTime, saveWakeTime } from "@/lib/store";
import { DEFAULT_WAKE, wakePlan } from "@/lib/wake";

/**
 * 明日の髪から、何時に起きれば間に合うかを出す。
 * 予報の画面は 1 画面に収める作りなので、「明日」のカードの 2 段目に置く
 */
export function WakeLine({ hairHpa, length }: { hairHpa: number; length: Length }) {
  const [usual, setUsual] = useState(DEFAULT_WAKE);
  useEffect(() => setUsual(loadWakeTime() || DEFAULT_WAKE), []);

  const plan = wakePlan(hairHpa, usual, length);
  return (
    <div className="wake" role="group" aria-label="明日の朝">
      <span className="row-day">
        起きる
        <small>明日の朝</small>
      </span>
      <span className="wake-at">
        <b>{plan.wakeAt}</b>
        <small>{plan.extra > 0 ? `髪を直す ${plan.extra} 分早く` : "いつもどおりで大丈夫"}</small>
      </span>
      <label className="wake-usual">
        <small>いつも</small>
        <input
          type="time"
          value={usual}
          step={300}
          aria-label="いつも起きる時間"
          onChange={(e) => {
            const v = e.target.value || DEFAULT_WAKE;
            setUsual(v);
            saveWakeTime(v);
          }}
        />
      </label>
    </div>
  );
}
