"use client";

// カメラの映像から、顔の向き・大きさ・位置を読む（MediaPipe Face Landmarker）。
// 向きは顔の点の 3 次元の位置から、顔の正面方向（法線）を出して角度にする。
// 左右は「本人から見て」で、鏡像にしない元の映像が基準。

import type { FaceLandmarker, NormalizedLandmark } from "@mediapipe/tasks-vision";

const MODEL = "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task";

export type Pose = {
  /** 左右の向き（度）。本人の右を向くと負、左を向くと正 */
  yaw: number;
  /** 上下の向き（度）。うつむくと正、見上げると負。スマホが顔より低いと負に寄る */
  pitch: number;
  /** 首のかしげ（度） */
  roll: number;
  /** 顔の幅（映像の幅に対する割合） */
  width: number;
  /** 顔の中心（0〜1） */
  cx: number;
  cy: number;
};

let loading: Promise<FaceLandmarker> | null = null;
let lastDetectMs = 0;

export function loadFaceLandmarker(): Promise<FaceLandmarker> {
  loading ??= (async () => {
    const { FaceLandmarker, FilesetResolver } = await import("@mediapipe/tasks-vision");
    const fileset = await FilesetResolver.forVisionTasks("/mediapipe");
    const create = (delegate: "GPU" | "CPU") =>
      FaceLandmarker.createFromOptions(fileset, { baseOptions: { modelAssetPath: MODEL, delegate }, runningMode: "VIDEO", numFaces: 1 });
    // GPU が使えない端末では CPU で動かす
    return create("GPU").catch(() => create("CPU"));
  })();
  loading.catch(() => {
    loading = null;
  });
  return loading;
}

/**
 * MediaPipe の VIDEO モードは単調増加する整数タイムスタンプを要求する。
 * 複数の画面（撮影・頭上の空）で同じインスタンスを使い回しても止まらないよう、ここで安全に呼ぶ。
 */
export function detectFace(landmarker: FaceLandmarker, video: HTMLVideoElement): NormalizedLandmark[] | null {
  if (video.readyState < 2 || video.videoWidth === 0 || video.videoHeight === 0) return null;
  const ts = Math.max(lastDetectMs + 1, Math.round(performance.now()));
  lastDetectMs = ts;
  try {
    return landmarker.detectForVideo(video, ts).faceLandmarks[0] ?? null;
  } catch {
    return null;
  }
}

const DEG = 180 / Math.PI;

/**
 * 顔の点から向きを求める。点の番号は MediaPipe の 468 点モデル。
 * aspect は映像の 幅 ÷ 高さ（x と z は幅、y は高さで割られているので、そろえてから計算する）
 */
export function poseFrom(points: NormalizedLandmark[], aspect: number): Pose {
  const p = (i: number) => ({ x: points[i].x * aspect, y: points[i].y, z: points[i].z * aspect });
  const r = p(234); // 本人の右の頬の端（元の映像では左側）
  const l = p(454); // 本人の左の頬の端
  const top = p(10); // 額の上
  const chin = p(152);

  const across = { x: l.x - r.x, y: l.y - r.y, z: l.z - r.z };
  const down = { x: chin.x - top.x, y: chin.y - top.y, z: chin.z - top.z };
  // 顔の正面方向 = 横の線 × 縦の線。カメラの方を向く向き（z が負）にそろえる
  let n = {
    x: across.y * down.z - across.z * down.y,
    y: across.z * down.x - across.x * down.z,
    z: across.x * down.y - across.y * down.x,
  };
  if (n.z > 0) n = { x: -n.x, y: -n.y, z: -n.z };

  // 本人の右を向くと、顔は元の映像の左（x が負）を向く
  const yaw = Math.atan2(n.x, -n.z) * DEG;
  // うつむくと、顔は下（y が正）を向く
  const pitch = Math.atan2(n.y, -n.z) * DEG;
  let roll = Math.atan2(across.y, across.x) * DEG;
  if (roll > 90) roll -= 180;
  if (roll < -90) roll += 180;

  const xs = [points[234].x, points[454].x];
  return {
    yaw,
    pitch,
    roll,
    width: Math.abs(xs[1] - xs[0]),
    cx: (xs[0] + xs[1]) / 2,
    cy: (points[10].y + points[152].y) / 2,
  };
}
