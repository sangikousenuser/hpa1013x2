"use client";

// YouCam の分析の進み具合。ボタンの位置に進捗バーを出し、その下に今どこを調べているかを並べる。
// サーバーから届く「写真を送った」「くせの判定が終わった」などの知らせで進み、
// 判定の途中も止まって見えないよう、時間に合わせて少しずつ伸ばす。

import { useEffect, useState } from "react";
import type { Progress } from "@/lib/analyzeClient";
import type { TaskKey } from "@/lib/youcam";

type TaskState = "waiting" | "running" | "done" | "failed";
export type ProgressState = {
  upload: { done: number; total: number };
  tasks: Partial<Record<TaskKey, { state: TaskState; since: number }>>;
};

const LABELS: Record<TaskKey, string> = { type: "くせの強さ", frizz: "広がり", length: "長さ", density: "髪の量" };

export const emptyProgress = (total: number): ProgressState => ({ upload: { done: 0, total }, tasks: {} });

export function reduceProgress(prev: ProgressState, p: Progress): ProgressState {
  if (p.kind === "upload") return { ...prev, upload: { done: p.done, total: p.total } };
  return { ...prev, tasks: { ...prev.tasks, [p.task]: { state: p.state, since: performance.now() } } };
}

export function AnalyzeProgress({ progress, keys }: { progress: ProgressState; keys: TaskKey[] }) {
  const [now, setNow] = useState(() => performance.now());
  useEffect(() => {
    const id = setInterval(() => setNow(performance.now()), 200);
    return () => clearInterval(id);
  }, []);

  const share = 0.75 / keys.length;
  const { upload, tasks } = progress;

  let ratio = 0.25 * (upload.total ? upload.done / upload.total : 0);
  for (const k of keys) {
    const t = tasks[k];
    if (!t) continue;
    if (t.state === "done" || t.state === "failed") ratio += share;
    else ratio += share * Math.min(0.85, (now - t.since) / 18_000);
  }
  const percent = Math.round(Math.min(0.99, ratio) * 100);

  const uploading = upload.done < upload.total;
  const current = uploading ? null : keys.find((k) => tasks[k]?.state === "running");
  const label = uploading ? `写真を送っています（${upload.done}/${upload.total}）` : current ? `${LABELS[current]}を調べています` : "結果をまとめています";

  return (
    <div className="analyze">
      <div className="analyze-bar glass" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} aria-label="分析の進み具合">
        <span className="analyze-fill" style={{ width: `${percent}%` }} />
        <span className="analyze-label">
          {label}
          <b>{percent}%</b>
        </span>
      </div>
      <ol className="analyze-steps card">
        <li data-state={uploading ? "running" : "done"}>
          写真を送る
          <small>
            {upload.done}/{upload.total}
          </small>
        </li>
        {keys.map((k) => (
          <li key={k} data-state={tasks[k]?.state ?? "waiting"}>
            {LABELS[k]}
            {tasks[k]?.state === "failed" && <small>判定できませんでした</small>}
          </li>
        ))}
      </ol>
    </div>
  );
}
