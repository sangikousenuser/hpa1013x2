"use client";

// 頭をゆっくり左右に振るだけで、正面・右・左の 3 枚をそろえる。止まって待つ必要はない。
// 撮っているあいだは、向きごとに一番よい場面（映像のコマ）を覚えておくだけにして、
// 振り終わってから、覚えた場面から YouCam に送る写真をまとめて切り出す。
//
// YouCam の条件：正面は傾き 10° 以内、左右は 15° より大きく、3 枚とも同じサイズ。
// 顔が写真の幅の 50〜80% を占め、髪の上の端まで写っていること。
// 撮る人は髪全体が入る楽な距離で構えればよく、切り抜きはアプリがする
// （顔の幅が写真の 56% になるように、髪の上の端まで入れて切り抜く。左右は正面と同じ大きさ）。
// 長さの判定用に、正面の場面から肩より下まで入る広めの写真も作る。
//
// 場面のよさは lib/sweep.ts：目標の角度に近いほど、動きが遅いほどよい。
// 横顔は振り返す瞬間に動きが止まるので、そこが選ばれやすい。
//
// 横を向くと画面が見えないので、振動でも伝える：
// - 横の目標に近づくほど「コツ、コツ」の間隔が短くなる
// - 向きを 1 つ見つけたら 2 回、全部そろったら 3 回

import { useCallback, useEffect, useRef, useState } from "react";
import { FACE_SHARE, frameFor, PHOTO_H as H, PHOTO_W as W, wideAround, type Rect } from "@/lib/cameraFrame";
import { haptic, HAPTIC } from "@/lib/haptics";
import { detectFace, loadFaceLandmarker, poseFrom, type Pose } from "@/lib/headPose";
import { FRONT_MAX, frameScore, SIDE_MAX, SIDE_MIN, sweepDone, towardRight, zoneOf, ZONES, type Zone } from "@/lib/sweep";

export type ShotKey = Zone;
/** wide は長さの判定用の広めの正面写真 */
export type Shots = Partial<Record<ShotKey | "wide", File>>;

export const STEPS: { key: ShotKey; label: string }[] = [
  { key: "front", label: "正面" },
  { key: "right", label: "右" },
  { key: "left", label: "左" },
];

const GUIDE: Record<Zone, { title: string; sub: string; arrow?: "left" | "right" }> = {
  front: { title: "正面を向いてください", sub: "髪を下ろして、髪全体を枠に入れてください" },
  right: { title: "ゆっくり右を向いてください", sub: "点が右の緑の範囲に入ったら、左を向いてください", arrow: "right" },
  left: { title: "そのまま左を向いてください", sub: "点が左の緑の範囲に入ったら、正面に戻ってください", arrow: "left" },
};

const GRACE_MS = 300;
const MANUAL_AFTER_MS = 10_000;
const SMOOTH = 0.35;
/** 同じ向きの場面を覚えなおす間隔 */
const GRAB_GAP_MS = 120;
const TILT_MAX = 14;

// 画面の枠（髪を含めた頭の形）に対する、顔の幅の目安
const VIEW_MIN = { front: 0.2, right: 0.14, left: 0.14 } as const;
// 縦長の画面では左右が切れて見えるので、上限は控えめに
const VIEW_MAX = 0.45;

/** メーターの端（本人の右へ向いた角度） */
const GAUGE_MAX = 70;

type Check = { ok: boolean; message: string };

function check(step: Zone, pose: Pose | null, dark: boolean): Check {
  if (dark) return { ok: false, message: "暗いようです。明るい場所へ移動してください" };
  if (!pose) return { ok: false, message: "枠の中に頭を入れてください" };
  // ここでは髪全体が枠に入る距離かを見る。YouCam が求める顔の大きさへは、あとで切り抜いて合わせる
  const front = step === "front";
  if (pose.width < VIEW_MIN[step]) return { ok: false, message: "もう少し近づいてください" };
  if (pose.width > VIEW_MAX) return { ok: false, message: "少し離れて、髪全体を枠に入れてください" };
  if (Math.abs(pose.cx - 0.5) > (front ? 0.14 : 0.22) || pose.cy < 0.3 || pose.cy > 0.62) return { ok: false, message: "頭を枠の中央に合わせてください" };

  if (front) {
    if (Math.abs(pose.yaw) > FRONT_MAX) return { ok: false, message: "まっすぐ前を向いてください" };
    if (pose.pitch > TILT_MAX) return { ok: false, message: "あごを少し上げてください" };
    if (pose.pitch < -TILT_MAX) return { ok: false, message: "スマホを目の高さに上げてください" };
    if (Math.abs(pose.roll) > 10) return { ok: false, message: "首をかしげずに、まっすぐにしてください" };
    return { ok: true, message: "いいですね" };
  }
  const side = step === "right" ? "右" : "左";
  const toward = step === "right" ? towardRight(pose) : -towardRight(pose);
  if (toward < -8) return { ok: false, message: `${side}を向いてください` };
  if (toward < SIDE_MIN * 0.6) return { ok: false, message: `もう少し${side}を向いてください` };
  if (toward < SIDE_MIN) return { ok: false, message: `あと少し${side}を向いてください` };
  if (toward > SIDE_MAX) return { ok: false, message: "向きすぎです。少し戻してください" };
  if (Math.abs(pose.pitch) > 22) return { ok: false, message: "顔の高さはそのままで、横を向いてください" };
  return { ok: true, message: step === "right" ? "次は左を向いてください" : "正面に戻ってください" };
}

/** 映像全体での位置・大きさを、送る 3:4 の写真の中での値に直す（中央の 3:4 を見せている画面の枠と同じ） */
function toCrop(p: Pose, vw: number, vh: number): Pose {
  const scale = Math.max(W / vw, H / vh);
  const fx = W / scale / vw; // 切り出す幅の割合
  const fy = H / scale / vh;
  return { ...p, width: p.width / fx, cx: (p.cx - 0.5) / fx + 0.5, cy: (p.cy - 0.5) / fy + 0.5 };
}

/** 角度のぶれをならす。顔を見失ったらならしをやめ、次に見つけた値から始める */
function smooth(prev: Pose | null, next: Pose): Pose {
  if (!prev) return next;
  const mix = (a: number, b: number) => a + (b - a) * SMOOTH;
  return {
    yaw: mix(prev.yaw, next.yaw),
    pitch: mix(prev.pitch, next.pitch),
    roll: mix(prev.roll, next.roll),
    width: mix(prev.width, next.width),
    cx: mix(prev.cx, next.cx),
    cy: mix(prev.cy, next.cy),
  };
}

let audio: AudioContext | null = null;

/**
 * 「撮影をはじめる」を押したときに呼ぶ。
 * iPhone の Safari は、押した操作の中でないと音と読み上げを始められないので、ここで準備する。
 * 顔のモデルの読み込みもここから始めて、カメラが開いたらすぐ判定できるようにする。
 */
export function primeCamera() {
  loadFaceLandmarker().catch(() => {});
  try {
    audio ??= new AudioContext();
    void audio.resume();
  } catch {
    audio = null;
  }
  if ("speechSynthesis" in window) speechSynthesis.speak(new SpeechSynthesisUtterance(""));
}

/** 向きを 1 つ見つけたときの「ピッ」 */
function beep() {
  if (!audio) return;
  const t = audio.currentTime;
  const osc = audio.createOscillator();
  const gain = audio.createGain();
  osc.frequency.value = 1320;
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(0.25, t + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.15);
  osc.connect(gain).connect(audio.destination);
  osc.start(t);
  osc.stop(t + 0.16);
}

function speak(text: string) {
  if (!("speechSynthesis" in window)) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = "ja-JP";
  u.rate = 1.1;
  speechSynthesis.speak(u);
}

/** 覚えておく場面。映像のコマを同期コピーした canvas と、その瞬間の生ポーズ（手で撮ったときは null） */
type Moment = { canvas: HTMLCanvasElement; pose: Pose | null; score: number; vw: number; vh: number };

/** 場面から rect（なければ中央の 3:4）を 960×1280 に切り出して JPEG にする（鏡像にしない元の向き） */
async function cut(m: Moment, name: string, rect?: Rect): Promise<File> {
  const scale = Math.max(W / m.vw, H / m.vh);
  const r = rect ?? { sx: (m.vw - W / scale) / 2, sy: (m.vh - H / scale) / 2, sw: W / scale, sh: H / scale };
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  canvas.getContext("2d")!.drawImage(m.canvas, r.sx, r.sy, r.sw, r.sh, 0, 0, W, H);
  const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("撮影できませんでした"))), "image/jpeg", 0.9));
  canvas.width = 0;
  canvas.height = 0;
  return new File([blob], `${name}.jpg`, { type: "image/jpeg" });
}

/** 決まった大きさで切り抜けないとき（正面と距離が変わったなど）は、顔を中心に映像の内側へ収めて切る */
function clampRect(p: Pose, vw: number, vh: number, cropW: number): Rect {
  const sw = Math.min(cropW, vw, (vh * W) / H);
  const sh = (sw * H) / W;
  return {
    sx: Math.min(vw - sw, Math.max(0, p.cx * vw - sw / 2)),
    sy: Math.min(vh - sh, Math.max(0, p.cy * vh - 0.56 * sh)),
    sw,
    sh,
  };
}

/** 覚えた場面から写真を並列で作る。左右は正面と同じ大きさで切り抜く */
async function develop(best: Record<Zone, Moment>, wide: boolean): Promise<Shots> {
  const f = best.front;
  let cropW: number | null = null;
  const rectFor = (zone: Zone, m: Moment): Rect | undefined => {
    if (!m.pose) return undefined;
    const r = frameFor(zone, m.pose, m.vw, m.vh, cropW);
    return typeof r === "string" ? clampRect(m.pose, m.vw, m.vh, cropW ?? (m.pose.width * m.vw) / FACE_SHARE) : r;
  };
  const frontRect = rectFor("front", f);
  if (frontRect) cropW = frontRect.sw;
  const rightRect = rectFor("right", best.right);
  const leftRect = rectFor("left", best.left);
  const [frontFile, rightFile, leftFile, wideFile] = await Promise.all([
    cut(f, "front", frontRect),
    cut(best.right, "right", rightRect),
    cut(best.left, "left", leftRect),
    wide && f.pose ? cut(f, "wide", wideAround(f.pose, f.vw, f.vh)) : Promise.resolve(undefined),
  ]);
  return wideFile ? { front: frontFile, right: rightFile, left: leftFile, wide: wideFile } : { front: frontFile, right: rightFile, left: leftFile };
}

/** サムネイルを同期で縮小コピーしてから JPEG URL にする（元 canvas が後で上書きされても安全） */
function thumbOf(src: HTMLCanvasElement): Promise<string> {
  const c = document.createElement("canvas");
  c.width = 68;
  c.height = 88;
  const scale = Math.max(c.width / src.width, c.height / src.height);
  const w = c.width / scale;
  const h = c.height / scale;
  c.getContext("2d")!.drawImage(src, (src.width - w) / 2, (src.height - h) / 2, w, h, 0, 0, c.width, c.height);
  return new Promise<string>((resolve) => {
    c.toBlob((blob) => {
      c.width = 0;
      c.height = 0;
      resolve(blob ? URL.createObjectURL(blob) : "");
    }, "image/jpeg", 0.7);
  });
}

const pct = (r: number) => `${((r + GAUGE_MAX) / (2 * GAUGE_MAX)) * 100}%`;

export function GuidedCamera({
  open,
  onClose,
  onDone,
  wide = false,
}: {
  open: boolean;
  onClose: () => void;
  onDone: (shots: Shots) => void;
  /** 長さの判定用の広めの正面写真（shots.wide）も作る */
  wide?: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const gauge = useRef<HTMLDivElement>(null);
  const [target, setTarget] = useState<Zone | null>("front");
  const [found, setFound] = useState<Partial<Record<Zone, boolean>>>({});
  const [status, setStatus] = useState<Check>({ ok: false, message: "カメラを準備しています…" });
  const [fatal, setFatal] = useState<string | null>(null);
  const [manual, setManual] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [flash, setFlash] = useState(0);
  const [voice, setVoice] = useState(true);
  const [thumbs, setThumbs] = useState<Partial<Record<Zone, string>>>({});
  // 音声の切り替えや親の再描画でカメラを止めないよう、ref で持つ
  const voiceRef = useRef(voice);
  voiceRef.current = voice;
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;
  const wideRef = useRef(wide);
  wideRef.current = wide;

  const state = useRef({
    /** 映像全体での顔（ならした値） */
    vpose: null as Pose | null,
    lastYaw: 0,
    lastAt: 0,
    /** 向きの変わる速さ（度/秒） */
    speed: 0,
    lostSince: 0,
    dark: false,
    best: {} as Partial<Record<Zone, Moment>>,
    /** 向きを初めて見つけた時刻 */
    found: {} as Partial<Record<Zone, number>>,
    lastGrab: { front: 0, right: 0, left: 0 } as Record<Zone, number>,
    done: false,
    target: "front" as Zone | null,
    targetSince: 0,
    message: "",
    messageSince: 0,
    spoken: "",
    spokenAt: 0,
    lastTick: 0,
  });

  const release = () => {
    Object.values(state.current.best).forEach((m) => {
      if (!m) return;
      m.canvas.width = 0;
      m.canvas.height = 0;
    });
    state.current.best = {};
  };

  /** 場面をその場で同期コピーして覚える。ポーズと映像がずれないように非同期を挟まない */
  const remember = useCallback((zone: Zone, pose: Pose | null, score: number, now: number) => {
    const v = video.current;
    const s = state.current;
    if (!v || s.done || v.videoWidth === 0 || v.videoHeight === 0) return;
    const vw = v.videoWidth;
    const vh = v.videoHeight;
    s.lastGrab[zone] = now;
    const canvas = s.best[zone]?.canvas ?? document.createElement("canvas");
    if (canvas.width !== vw || canvas.height !== vh) {
      canvas.width = vw;
      canvas.height = vh;
    }
    canvas.getContext("2d")!.drawImage(v, 0, 0, vw, vh);
    s.best[zone] = { canvas, pose: pose && { ...pose }, score, vw, vh };
    if (s.found[zone] === undefined) {
      s.found[zone] = now;
      setFound((f) => ({ ...f, [zone]: true }));
      setFlash((n) => n + 1);
      beep();
      if (ZONES.some((z) => z !== zone && s.found[z] === undefined)) haptic(HAPTIC.shot);
      void thumbOf(canvas).then((url) => {
        if (url) setThumbs((t) => ({ ...t, [zone]: url }));
      });
    }
  }, []);

  /** 振り終わったら、覚えた場面から写真を作って渡す */
  const finish = useCallback(async () => {
    const s = state.current;
    if (s.done) return;
    s.done = true;
    setFinishing(true);
    setStatus({ ok: true, message: "いちばんよい場面を写真にしています…" });
    haptic(HAPTIC.done);
    if (voiceRef.current) speak("撮影できました。分析します");
    try {
      const shots = await develop(s.best as Record<Zone, Moment>, wideRef.current);
      onDoneRef.current(shots);
    } catch {
      setFatal("写真を作れませんでした。もう一度お試しください。");
    } finally {
      release();
    }
  }, []);

  /** 顔の向きを読めないとき・うまく見つからないときの手動の撮影。足りない向きを順に埋める */
  const takeManual = useCallback(() => {
    const s = state.current;
    const zone = ZONES.find((z) => s.found[z] === undefined);
    if (!zone) return;
    remember(zone, s.vpose, -Infinity, performance.now());
    const next = ZONES.find((z) => !s.best[z]) ?? null;
    s.target = next;
    setTarget(next);
    if (!next) void finish();
  }, [remember, finish]);

  // 開閉
  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  // カメラと顔の検出
  useEffect(() => {
    if (!open) return;
    const s = state.current;
    release();
    Object.assign(s, {
      vpose: null,
      lastAt: 0,
      speed: 0,
      lostSince: 0,
      found: {},
      lastGrab: { front: 0, right: 0, left: 0 },
      done: false,
      target: "front",
      targetSince: performance.now(),
      message: "",
      spoken: "",
    });
    setTarget("front");
    setFound({});
    setFinishing(false);
    setThumbs((t) => {
      Object.values(t).forEach((u) => u && URL.revokeObjectURL(u));
      return {};
    });
    setFatal(null);
    setManual(false);
    setStatus({ ok: false, message: "カメラを準備しています…" });

    let stream: MediaStream | null = null;
    let raf = 0;
    let stopped = false;
    const probe = document.createElement("canvas");
    probe.width = probe.height = 24;
    let lastProbe = 0;
    let lastDetect = 0;

    const show = (c: Check, now: number) => {
      if (c.message !== s.message) {
        s.message = c.message;
        s.messageSince = now;
        setStatus(c);
      }
      // 同じ案内が 1.5 秒続いたら声でも伝える（同じ言葉は 5 秒あける）
      if (!c.ok && voiceRef.current && now - s.messageSince > 1500 && now - s.spokenAt > 2500 && (c.message !== s.spoken || now - s.spokenAt > 5000)) {
        s.spoken = c.message;
        s.spokenAt = now;
        speak(c.message);
      }
    };

    (async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setFatal("カメラを使うには、安全な接続（HTTPS）で開いてください。");
        return;
      }
      // カメラの起動と顔のモデルの読み込みを同時に進める
      const landmarkerReady = loadFaceLandmarker().catch(() => null);
      try {
        // 4:3（縦持ち 3:4）はスマホ前カメラ本来の画角に近く、髪の上まで入りやすく MediaPipe の負荷も軽い
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 960 } }, audio: false });
      } catch (e) {
        setFatal(e instanceof DOMException && e.name === "NotAllowedError" ? "カメラの使用が許可されていません。ブラウザの設定で許可してください。" : "カメラを起動できませんでした。");
        return;
      }
      if (stopped) return stream.getTracks().forEach((t) => t.stop());
      const v = video.current!;
      v.srcObject = stream;
      await v.play().catch(() => {});
      if (voiceRef.current) speak(GUIDE.front.title);

      const landmarker = await landmarkerReady;
      if (stopped) return;
      if (!landmarker) {
        setManual(true);
        setStatus({ ok: false, message: "自動撮影ができません。正面・右・左の順にボタンを押して撮影してください" });
        return;
      }
      s.targetSince = performance.now();

      const loop = (now: number) => {
        if (stopped || s.done) return;
        raf = requestAnimationFrame(loop);
        if (v.readyState < 2 || now - lastDetect < 60) return;
        lastDetect = now;

        if (now - lastProbe > 500) {
          lastProbe = now;
          const ctx = probe.getContext("2d", { willReadFrequently: true })!;
          ctx.drawImage(v, 0, 0, 24, 24);
          const px = ctx.getImageData(0, 0, 24, 24).data;
          let sum = 0;
          for (let i = 0; i < px.length; i += 4) sum += 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
          s.dark = sum / (px.length / 4) < 55;
        }

        const landmarks = detectFace(landmarker, v);
        const vw = v.videoWidth;
        const vh = v.videoHeight;
        const raw = landmarks ? poseFrom(landmarks, vw / vh) : null;
        // 顔を一瞬見失っても 0.3 秒は直前の表示用ポーズを保つ（撮影には必ず今の生ポーズ raw を使う）
        if (raw) {
          s.vpose = smooth(s.vpose, raw);
          s.lostSince = 0;
        } else {
          s.lostSince ||= now;
          if (now - s.lostSince > GRACE_MS) {
            s.vpose = null;
            s.speed = 0;
          }
        }
        const vp = s.vpose;
        if (raw && s.lastAt) {
          const dt = (now - s.lastAt) / 1000;
          if (dt > 0.005) s.speed += (Math.abs(raw.yaw - s.lastYaw) / dt - s.speed) * 0.5;
        }
        if (raw) {
          s.lastYaw = raw.yaw;
          s.lastAt = now;
        } else {
          s.lastAt = 0;
        }
        const pose = vp && toCrop(vp, vw, vh);
        const frontM = s.best.front;
        const frontW = frontM?.pose && frontM.vw === vw ? (frontM.pose.width * frontM.vw) / FACE_SHARE : null;

        // 生ポーズ raw が条件を満たすなら、どの向きでもこれまでよりよい場面を同期コピーして覚える
        const rawZone = raw ? zoneOf(raw) : null;
        if (raw && rawZone) {
          const rawCrop = toCrop(raw, vw, vh);
          const ok = check(rawZone, rawCrop, s.dark).ok && typeof frameFor(rawZone, raw, vw, vh, rawZone === "front" ? null : frontW) !== "string";
          const score = frameScore(rawZone, raw, s.speed);
          const best = s.best[rawZone];
          if (ok && (!best || score > best.score) && now - s.lastGrab[rawZone] > GRAB_GAP_MS) {
            remember(rawZone, raw, score, now);
          }
        }

        // 次に案内する向き：まず正面を案内し、正面が取れたら足りない横顔を案内する
        const zone = vp ? zoneOf(vp) : null;
        const missing = ZONES.filter((z) => s.found[z] === undefined);
        const next = missing[0] === "front" ? "front" : zone && missing.includes(zone) ? zone : (missing[0] ?? null);
        if (next !== s.target) {
          s.target = next;
          s.targetSince = now;
          setTarget(next);
          if (next && voiceRef.current) speak(GUIDE[next].title);
        }

        // メーター：本人の右へ向いた角度
        const el = gauge.current;
        if (el) {
          el.style.opacity = vp ? "1" : "0.35";
          if (vp) el.style.setProperty("--v", String(Math.min(1, Math.max(0, (towardRight(vp) + GAUGE_MAX) / (2 * GAUGE_MAX)))));
          el.classList.toggle("is-ok", zone !== null);
        }

        if (next) {
          let c = check(next, pose, s.dark);
          // 向きが合っていても切り抜き条件を満たさないときは、直し方をはっきり伝える
          if (c.ok && vp) {
            const frame = frameFor(next, vp, vw, vh, next === "front" ? null : frontW);
            if (typeof frame === "string") c = { ok: false, message: frame };
          }
          show(c, now);
          // 横の目標まであと何度かで、振動の間隔を変える（近いほど速い）
          if (next !== "front" && vp) {
            const toward = next === "right" ? towardRight(vp) : -towardRight(vp);
            const away = SIDE_MIN - toward;
            if (away > 0 && away < 40 && now - s.lastTick > 120 + away * 18) {
              s.lastTick = now;
              haptic(HAPTIC.tick);
            }
          }
          if (now - s.targetSince > MANUAL_AFTER_MS) setManual(true);
        } else {
          show({ ok: true, message: "正面に戻ってください" }, now);
        }

        if (sweepDone(s.found, now, vp)) void finish();
      };
      raf = requestAnimationFrame(loop);
    })();

    return () => {
      stopped = true;
      cancelAnimationFrame(raf);
      stream?.getTracks().forEach((t) => t.stop());
      if ("speechSynthesis" in window) speechSynthesis.cancel();
      release();
      setThumbs((t) => {
        Object.values(t).forEach((u) => u && URL.revokeObjectURL(u));
        return {};
      });
    };
  }, [open, remember, finish]);

  const guide = target ? GUIDE[target] : null;
  const count = ZONES.filter((z) => found[z]).length;

  return (
    <dialog ref={dialog} className="camera" aria-labelledby="camera-title" onClose={onClose}>
      <video ref={video} playsInline muted autoPlay aria-hidden="true" />

      <svg className="camera-guide" viewBox="0 0 300 400" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <defs>
          <mask id="face-hole">
            <rect width="300" height="400" fill="#fff" />
            <ellipse cx="150" cy="168" rx="84" ry="112" fill="#000" />
          </mask>
        </defs>
        <rect width="300" height="400" className="camera-dim" mask="url(#face-hole)" />
        {/* 外側は髪を含めた頭、内側の薄い線は顔の目安 */}
        <ellipse cx="150" cy="168" rx="84" ry="112" className={status.ok ? "camera-oval is-ok" : "camera-oval"} />
        <ellipse cx="150" cy="186" rx="42" ry="56" className="camera-face" />
      </svg>

      {guide?.arrow && !finishing && (
        <div key={target} className={`camera-arrow is-${guide.arrow}`} aria-hidden="true">
          <span />
          <span />
          <span />
        </div>
      )}

      <div key={flash} className={flash ? "camera-flash" : undefined} aria-hidden="true" />

      <header className="camera-top">
        <ol className="camera-steps" aria-label="撮影の進み具合">
          {STEPS.map((s) => (
            <li key={s.key} aria-current={s.key === target ? "step" : undefined} className={found[s.key] ? "is-done" : undefined}>
              {thumbs[s.key] ? <img src={thumbs[s.key]} alt="" /> : null}
            </li>
          ))}
        </ol>
        <button type="button" className="camera-icon glass glass-interactive" aria-label={voice ? "音声案内を止める" : "音声案内を使う"} aria-pressed={voice} onClick={() => setVoice(!voice)}>
          {voice ? "音声オン" : "音声オフ"}
        </button>
      </header>

      <div className="camera-panel glass">
        {fatal ? (
          <>
            <h2 id="camera-title">カメラを使えません</h2>
            <p>{fatal}</p>
          </>
        ) : (
          <>
            <p className="camera-count">{count} / 3</p>
            <h2 id="camera-title" key={finishing ? "done" : (target ?? "back")} className="fade-in">
              {finishing ? "撮影できました" : guide ? guide.title : "正面に戻ってください"}
            </h2>
            <p className="camera-sub">{finishing ? "これから写真を送って分析します" : guide ? guide.sub : "そろいました。あと少しで終わります"}</p>
            {/* 左右に振る範囲。緑の 3 か所（左・正面・右）を通れば撮れる。画面は鏡なので、右を向くと点は右へ */}
            <div ref={gauge} className="sweep-gauge" aria-hidden="true">
              <span className={found.left ? "sweep-zone is-done" : "sweep-zone"} style={{ left: pct(-SIDE_MAX), width: `calc(${pct(-SIDE_MIN)} - ${pct(-SIDE_MAX)})` }} />
              <span className={found.front ? "sweep-zone is-done" : "sweep-zone"} style={{ left: pct(-FRONT_MAX), width: `calc(${pct(FRONT_MAX)} - ${pct(-FRONT_MAX)})` }} />
              <span className={found.right ? "sweep-zone is-done" : "sweep-zone"} style={{ left: pct(SIDE_MIN), width: `calc(${pct(SIDE_MAX)} - ${pct(SIDE_MIN)})` }} />
              <span className="sweep-dot" />
            </div>
            <p className="sweep-labels" aria-hidden="true">
              <span>左</span>
              <span>正面</span>
              <span>右</span>
            </p>
            <p className={status.ok ? "camera-status is-ok" : "camera-status"} role="status">
              {status.message}
            </p>
          </>
        )}
        <div className="camera-actions">
          <button type="button" className="button button-glass glass glass-interactive" onClick={() => dialog.current?.close()}>
            やめる
          </button>
          {!fatal && manual && !finishing && (
            <button type="button" className="button glass glass-prominent glass-interactive" onClick={takeManual}>
              {target ? `${STEPS.find((s) => s.key === target)?.label}を撮る` : "撮る"}
            </button>
          )}
        </div>
      </div>
    </dialog>
  );
}
