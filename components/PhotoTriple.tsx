"use client";

import { useEffect, useState } from "react";
import { Camera } from "./Icons";

export type Triple = { front?: File; right?: File; left?: File };

const SLOTS = [
  { key: "front", label: "正面", note: "まっすぐ" },
  { key: "right", label: "右向き", note: "右に45°" },
  { key: "left", label: "左向き", note: "左に45°" },
] as const;

/** 正面・右・左の 3 枚を撮るか、写真ライブラリから選ぶ（iPhone では「写真を撮る／ライブラリ」を選べる） */
export function PhotoTriple({ value, onChange }: { value: Triple; onChange: (t: Triple) => void }) {
  const [urls, setUrls] = useState<Record<string, string>>({});

  useEffect(() => {
    const next: Record<string, string> = {};
    for (const s of SLOTS) {
      const f = value[s.key];
      if (f) next[s.key] = URL.createObjectURL(f);
    }
    setUrls(next);
    return () => Object.values(next).forEach(URL.revokeObjectURL);
  }, [value]);

  return (
    <div className="photos">
      {SLOTS.map((s) => (
        <label key={s.key} className="photo">
          {urls[s.key] && <img src={urls[s.key]} alt="" />}
          <span className="photo-caption">
            <Camera />
            {s.label}
            <small>{s.note}</small>
          </span>
          <input
            type="file"
            accept="image/*"
            aria-label={`${s.label}の写真を撮るか選ぶ`}
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onChange({ ...value, [s.key]: f });
            }}
          />
        </label>
      ))}
    </div>
  );
}

export const isComplete = (t: Triple): t is Required<Triple> => Boolean(t.front && t.right && t.left);
