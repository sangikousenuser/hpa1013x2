"use client";

// 頭の上の空。前のカメラに映った自分の頭の上へ、今日の髪の予報に合わせた空を重ねる。
// 発表なしは晴れ、注意報は小雨、警報は大雨、特別警報は雷雨。顔の位置は MediaPipe で読み、毎フレーム追いかける。

import { useEffect, useRef, useState } from "react";
import type { AlertLevel } from "@/lib/alert";
import { detectFace, loadFaceLandmarker, poseFrom } from "@/lib/headPose";
import { CasterButton } from "./Caster";

const DROPS: Record<AlertLevel, number> = { none: 0, advisory: 10, warning: 22, emergency: 30 };
/** 位置のならし（大きいほどすぐ追いつく） */
const FOLLOW = 0.35;

function Cloud({ dark }: { dark: boolean }) {
  return (
    <svg className="sky-cloud" viewBox="0 0 200 110" aria-hidden="true">
      <path
        d="M48 100h112a34 34 0 0 0 4-67.8A46 46 0 0 0 76 26a32 32 0 0 0-28 74z"
        fill={dark ? "#4a5263" : "#f4f7fb"}
        stroke={dark ? "#2f3542" : "#dfe6ee"}
        strokeWidth="3"
      />
    </svg>
  );
}

export function HeadSky({ open, onClose, level, label, lines }: { open: boolean; onClose: () => void; level: AlertLevel; label: string; lines: string[] }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const sky = useRef<HTMLDivElement>(null);
  const [message, setMessage] = useState("カメラを準備しています…");

  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    let stream: MediaStream | null = null;
    let raf = 0;
    let stopped = false;
    let last = 0;
    let lastMsg = "カメラを準備しています…";
    const setMsg = (m: string) => {
      if (m !== lastMsg) {
        lastMsg = m;
        setMessage(m);
      }
    };
    const pos = { x: 0, y: 0, w: 0, seen: false };

    (async () => {
      if (!navigator.mediaDevices?.getUserMedia) return setMsg("カメラを使うには、安全な接続（HTTPS）で開いてください。");
      const ready = loadFaceLandmarker().catch(() => null);
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 960 } }, audio: false });
      } catch {
        return setMsg("カメラを使えませんでした。ブラウザの設定で許可してください。");
      }
      if (stopped) return stream.getTracks().forEach((t) => t.stop());
      const v = video.current!;
      v.srcObject = stream;
      await v.play().catch(() => {});
      const landmarker = await ready;
      if (stopped) return;
      if (!landmarker) return setMsg("顔の位置を確認できませんでした。");
      setMsg("カメラに顔を向けてください");

      const loop = (now: number) => {
        if (stopped) return;
        raf = requestAnimationFrame(loop);
        if (v.readyState < 2 || now - last < 33) return;
        last = now;
        const el = sky.current;
        if (!el) return;
        const face = detectFace(landmarker, v);
        if (!face) {
          el.style.opacity = "0";
          pos.seen = false;
          setMsg("カメラに顔を向けてください");
          return;
        }
        // 映像は画面いっぱいに切り取って（cover）鏡のように見せているので、画面の座標に直す
        const p = poseFrom(face, v.videoWidth / v.videoHeight);
        const cw = v.clientWidth;
        const ch = v.clientHeight;
        const scale = Math.max(cw / v.videoWidth, ch / v.videoHeight);
        const offX = (cw - v.videoWidth * scale) / 2;
        const offY = (ch - v.videoHeight * scale) / 2;
        const faceW = p.width * v.videoWidth * scale;
        const x = cw - (p.cx * v.videoWidth * scale + offX);
        // 額の上の点から、髪の分だけ上を頭のてっぺんとみる
        const top = face[10].y * v.videoHeight * scale + offY - faceW * 0.45;
        const w = faceW * 1.9;
        if (!pos.seen) Object.assign(pos, { x, y: top, w, seen: true });
        pos.x += (x - pos.x) * FOLLOW;
        pos.y += (top - pos.y) * FOLLOW;
        pos.w += (w - pos.w) * FOLLOW;
        el.style.opacity = "1";
        el.style.width = `${pos.w}px`;
        el.style.transform = `translate(${pos.x - pos.w / 2}px, ${pos.y - pos.w * 0.55}px)`;
        setMsg("");
      };
      raf = requestAnimationFrame(loop);
    })();

    return () => {
      stopped = true;
      cancelAnimationFrame(raf);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [open]);

  const drops = DROPS[level];

  return (
    <dialog ref={dialog} className={`camera head-sky is-${level}`} aria-labelledby="head-sky-title" onClose={onClose}>
      <video ref={video} playsInline muted autoPlay aria-hidden="true" />

      <div ref={sky} className="sky-over" aria-hidden="true">
        {level === "none" ? (
          <>
            <span className="sky-sun" />
            <Cloud dark={false} />
          </>
        ) : (
          <>
            <Cloud dark={level !== "advisory"} />
            {level === "emergency" && (
              <svg className="sky-bolt" viewBox="0 0 40 80">
                <path d="M24 0 6 44h14L12 80l24-48H22z" fill="#ffd60a" />
              </svg>
            )}
            <span className="sky-rain">
              {Array.from({ length: drops }, (_, i) => (
                // 位置と遅れは番号から決める（描くたびに変わらないように）
                <i key={i} style={{ left: `${(i * 37) % 100}%`, animationDelay: `${((i * 0.137) % 1).toFixed(2)}s` }} />
              ))}
            </span>
          </>
        )}
      </div>
      {level === "emergency" && <div className="sky-flash" aria-hidden="true" />}

      <div className="camera-panel glass">
        <p className="camera-count">あなたの頭上の空</p>
        <h2 id="head-sky-title">{label}</h2>
        {message && <p className="camera-status">{message}</p>}
        <div className="camera-actions">
          <button type="button" className="button button-glass glass glass-interactive" onClick={() => dialog.current?.close()}>
            閉じる
          </button>
          <CasterButton lines={lines} className="button button-glass glass glass-interactive" />
        </div>
      </div>
    </dialog>
  );
}
