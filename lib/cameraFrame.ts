// 撮った映像から YouCam に送る写真を切り抜く範囲を決める（GuidedCamera から使う。テストしやすいよう分けてある）
import type { Pose } from "./headPose.ts";

/** 送る写真の大きさ（3:4） */
export const PHOTO_W = 960;
export const PHOTO_H = 1280;
const W = PHOTO_W;
const H = PHOTO_H;

export type ShotStep = "front" | "right" | "left";

// 切り抜き：顔の幅が写真の幅に占める割合（YouCam は 50〜80%）と、顔の中心の高さ（上からの割合）
export const FACE_SHARE = 0.56;
const FACE_Y = 0.56;
// 切り抜く元の幅がこれより小さいと粗くなるので、近づいてもらう
const MIN_CROP_PX = 420;
// 長さの判定用の広めの写真：顔の幅を 28% にして、肩より下まで入れる
const WIDE_SHARE = 0.28;
const WIDE_FACE_Y = 0.28;

/** 映像から切り抜く範囲（映像のピクセル） */
export type Rect = { sx: number; sy: number; sw: number; sh: number };

/**
 * 顔（映像全体での位置）を基準に、幅 cropW の 3:4 を切り抜く範囲。
 * 映像からはみ出すときは内側へずらす。ずらしすぎて顔が端に寄るなら null
 */
export function cropAround(p: Pose, vw: number, vh: number, cropW: number, faceY: number): Rect | null {
  const sw = cropW;
  const sh = (cropW * H) / W;
  if (sw > vw || sh > vh) return null;
  const want = { x: p.cx * vw - sw / 2, y: p.cy * vh - faceY * sh };
  const sx = Math.min(vw - sw, Math.max(0, want.x));
  const sy = Math.min(vh - sh, Math.max(0, want.y));
  if (Math.abs(sx - want.x) > sw * 0.12 || Math.abs(sy - want.y) > sh * 0.1) return null;
  return { sx, sy, sw, sh };
}

/** 長さの判定用：顔を小さめにした広い範囲。映像に収まる範囲で、できるだけ広く */
export function wideAround(p: Pose, vw: number, vh: number): Rect {
  const sw = Math.min((p.width * vw) / WIDE_SHARE, vw, (vh * W) / H);
  const sh = (sw * H) / W;
  const sx = Math.min(vw - sw, Math.max(0, p.cx * vw - sw / 2));
  const sy = Math.min(vh - sh, Math.max(0, p.cy * vh - WIDE_FACE_Y * sh));
  return { sx, sy, sw, sh };
}

/**
 * いまの姿勢で撮るときの切り抜き範囲。だめなら直してほしいことを返す。
 * cropW は正面で決めた大きさ（左右も同じ大きさにする）。まだなければ顔の幅から決める
 */
export function frameFor(step: ShotStep, p: Pose, vw: number, vh: number, cropW: number | null): Rect | string {
  const faceW = p.width * vw;
  const w = step === "front" || !cropW ? faceW / FACE_SHARE : cropW;
  // 低解像度カメラ（640×480 など）で「近づく」と「離れる」が矛盾しないよう上限に合わせる
  const minCrop = Math.min(MIN_CROP_PX, Math.floor(((vh * W) / H) * 0.8));
  if (step === "front" && w < minCrop) return "もう少し近づいてください";
  if (step !== "front") {
    // 正面のときと距離が変わっていないか（横を向くと顔は細く見えるので広めに見る）
    const share = faceW / w;
    if (share < 0.28) return "少し近づいてください";
    if (share > 0.8) return "少し離れてください";
  }
  return cropAround(p, vw, vh, w, FACE_Y) ?? (w > vw || (w * H) / W > vh ? "少し離れて、髪全体を枠に入れてください" : "頭を画面の中央に合わせてください");
}

