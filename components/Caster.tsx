"use client";

// 髪予報キャスター。原稿を 1 文ずつ読み上げ、読んでいる文を字幕で出す（ブラウザーの音声合成なので費用はかからない）。
// iPhone の Safari は押した操作の中でないと読み上げを始められないので、押したときに全部の文をまとめて予約する。
// 字幕は自前の時計でも進める。声が出ない端末（音声なし・マナーモードなど）でも字幕だけで最後まで見られる。

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { spoken } from "@/lib/caster";
import { Speaker } from "./Icons";

/** 声が出ないときに 1 文を出しておく長さ */
const lineMs = (line: string) => Math.max(1800, line.length * 130);

const hasSpeech = () => typeof window !== "undefined" && "speechSynthesis" in window;

function japaneseVoice(): SpeechSynthesisVoice | undefined {
  if (!hasSpeech()) return undefined;
  const voices = speechSynthesis.getVoices().filter((v) => v.lang.replace("_", "-").startsWith("ja"));
  // 端末に入っていれば、聞きやすい声を先に選ぶ
  return voices.find((v) => /Kyoko|O-Ren|Google/.test(v.name)) ?? voices[0];
}

export function CasterButton({ lines, disabled, className = "link-button" }: { lines: string[]; disabled?: boolean; className?: string }) {
  const [current, setCurrent] = useState<number | null>(null);
  const shown = useRef<string[]>([]);
  const button = useRef<HTMLButtonElement>(null);
  const timer = useRef(0);
  /** 声が実際に出始めたら true。以後の字幕は声に合わせる */
  const voiced = useRef(false);

  const stop = () => {
    clearTimeout(timer.current);
    if (hasSpeech()) speechSynthesis.cancel();
    setCurrent(null);
  };

  // 画面を離れたら止める
  useEffect(
    () => () => {
      clearTimeout(timer.current);
      if (hasSpeech()) speechSynthesis.cancel();
    },
    [],
  );

  /** i 番目の字幕を出し、声が出ていなければ時間で次へ進める */
  const show = (i: number) => {
    clearTimeout(timer.current);
    if (i >= shown.current.length) return setCurrent(null);
    setCurrent(i);
    // 声が出ているときも、止まったまま字幕が残らないように長めの保険をかける
    timer.current = window.setTimeout(() => show(i + 1), lineMs(shown.current[i]) * (voiced.current ? 2.5 : 1));
  };

  const play = () => {
    if (current !== null) return stop();
    if (hasSpeech()) speechSynthesis.cancel();
    shown.current = lines;
    voiced.current = false;
    if (hasSpeech()) {
      const voice = japaneseVoice();
      lines.forEach((line, i) => {
        const u = new SpeechSynthesisUtterance(spoken(line));
        u.lang = "ja-JP";
        if (voice) u.voice = voice;
        u.rate = 1.05;
        u.onstart = () => {
          voiced.current = true;
          show(i);
        };
        if (i === lines.length - 1)
          u.onend = () => {
            if (!voiced.current) return;
            clearTimeout(timer.current);
            timer.current = window.setTimeout(() => setCurrent(null), 600);
          };
        speechSynthesis.speak(u);
      });
    }
    show(0);
  };

  return (
    <>
      <button ref={button} type="button" className={`caster-button ${className}`} onClick={play} disabled={disabled || !lines.length} aria-pressed={current !== null}>
        <Speaker />
        {current !== null ? "止める" : "読み上げ"}
      </button>
      {/* カードのガラス（backdrop-filter）の中では fixed が画面基準にならないので、body かカメラの画面に出す */}
      {current !== null &&
        createPortal(
          <div className="caster-caption" role="status">
            <span className="caster-label">髪予報</span>
            <p key={current} className="fade-in">
              {shown.current[current]}
            </p>
          </div>,
          button.current?.closest("dialog") ?? document.body,
        )}
    </>
  );
}
