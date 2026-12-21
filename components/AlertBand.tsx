"use client";

// 髪の警報・注意報の帯。押すと発表の基準をシートで見られる。
// 発表が変わったとき、画面に一度でも触れていればチャイムを鳴らす（ブラウザーは操作前の音を止めるため）。

import { useEffect, useRef, useState } from "react";
import { ALERT_THRESHOLDS, DRY_HUMIDITY, TYPHOON_HPA, type HairAlert } from "@/lib/alert";
import { Sheet } from "./Sheet";

let audio: AudioContext | null = null;

function unlockAudio() {
  audio ??= new AudioContext();
  if (audio.state === "suspended") audio.resume();
}

/** 2 音のチャイム。段階が上がるほど低く、回数を増やす */
function chime(level: HairAlert["level"]) {
  if (!audio || audio.state !== "running") return;
  const notes = level === "emergency" ? [660, 520, 660, 520] : level === "warning" ? [740, 587, 740, 587] : [880, 698];
  const t0 = audio.currentTime;
  notes.forEach((f, i) => {
    const osc = audio!.createOscillator();
    const gain = audio!.createGain();
    osc.type = "sine";
    osc.frequency.value = f;
    const t = t0 + i * 0.32;
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(0.12, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.6);
    osc.connect(gain).connect(audio!.destination);
    osc.start(t);
    osc.stop(t + 0.62);
  });
}

export function AlertBand({ alert, typhoonNo, hair }: { alert: HairAlert; typhoonNo: number | null; hair: number }) {
  const [open, setOpen] = useState(false);
  const last = useRef<string | null>(null);

  useEffect(() => {
    document.addEventListener("pointerdown", unlockAudio, { once: true });
    return () => document.removeEventListener("pointerdown", unlockAudio);
  }, []);

  useEffect(() => {
    const key = alert.title;
    if (last.current !== null && key && key !== last.current) chime(alert.level);
    last.current = key;
  }, [alert]);

  if (alert.level === "none") return null;

  return (
    <>
      <button
        key={alert.title}
        type="button"
        className={`alert-band alert-${alert.level}`}
        onClick={() => {
          unlockAudio();
          chime(alert.level);
          setOpen(true);
        }}
      >
        <strong>{alert.title}</strong>
        {typhoonNo !== null && <span className="alert-typhoon">髪台風 {typhoonNo} 号 接近中</span>}
      </button>

      <Sheet title="髪の警報・注意報" open={open} onClose={() => setOpen(false)}>
        <p className="sheet-advice">
          今日の髪の予報は {hair} hPa です。「{alert.title}」を発表しています。
          {typhoonNo !== null && `空の気圧も ${TYPHOON_HPA} hPa 未満のため、髪台風 ${typhoonNo} 号が接近しています。`}
        </p>
        <h3 className="sheet-sub">発表の基準（髪の hPa）</h3>
        <dl className="alert-table">
          <dt>
            <span className="alert-swatch alert-advisory" />
            うねり注意報
          </dt>
          <dd>{ALERT_THRESHOLDS.advisory} 未満</dd>
          <dt>
            <span className="alert-swatch alert-warning" />
            広がり警報
          </dt>
          <dd>{ALERT_THRESHOLDS.warning} 未満</dd>
          <dt>
            <span className="alert-swatch alert-emergency" />
            髪爆発特別警報
          </dt>
          <dd>{ALERT_THRESHOLDS.emergency} 未満</dd>
          <dt>
            <span className="alert-swatch alert-advisory" />
            静電気注意報
          </dt>
          <dd>髪が {ALERT_THRESHOLDS.advisory} hPa 以上で湿度 {DRY_HUMIDITY}% 以下</dd>
        </dl>
        <p className="sheet-note">色は気象庁と同じで、注意報は黄、警報は赤、特別警報は紫です。髪台風の番号は、この端末で髪台風を記録した日数です。</p>
      </Sheet>
    </>
  );
}
