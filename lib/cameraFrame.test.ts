import assert from "node:assert/strict";
import test from "node:test";
import { FACE_SHARE, frameFor, PHOTO_H, PHOTO_W, wideAround, type Rect } from "./cameraFrame.ts";
import type { Pose } from "./headPose.ts";

// iPhone の前カメラを縦に構えたときの映像
const VW = 1080;
const VH = 1920;
const face = (width: number, cx = 0.5, cy = 0.45, yaw = 0): Pose => ({ yaw, pitch: 0, roll: 0, width, cx, cy });
const isRect = (r: Rect | string): r is Rect => typeof r !== "string";

test("楽な距離（顔が画面の幅の 3 割）でも、顔が写真の 56% になるよう切り抜く", () => {
  const p = face(0.3);
  const r = frameFor("front", p, VW, VH, null);
  assert.ok(isRect(r));
  assert.equal(Math.round(((p.width * VW) / r.sw) * 100) / 100, FACE_SHARE);
  assert.ok(Math.abs(r.sh / r.sw - PHOTO_H / PHOTO_W) < 1e-9);
  assert.ok(r.sx >= 0 && r.sy >= 0 && r.sx + r.sw <= VW && r.sy + r.sh <= VH);
  // 額の上（顔の高さ ≒ 幅 × 1.2 の半分だけ上）から写真の上の端までに、髪が入る余白がある
  const foreheadTop = (p.cy * VH - (p.width * VW * 1.2) / 2 - r.sy) / r.sh;
  assert.ok(foreheadTop > 0.25, `額の上が写真の上から ${foreheadTop.toFixed(2)}`);
});

test("遠すぎると、粗くならないよう近づいてもらう", () => {
  assert.equal(frameFor("front", face(0.15), VW, VH, null), "もう少し近づいてください");
});

test("近すぎて映像から切り抜けないときは、離れてもらう", () => {
  assert.equal(frameFor("front", face(0.62), VW, VH, null), "少し離れて、髪全体を枠に入れてください");
});

test("横向きは正面と同じ大きさで切り抜き、距離が変わったら知らせる", () => {
  const front = frameFor("front", face(0.3), VW, VH, null);
  assert.ok(isRect(front));
  const side = frameFor("right", face(0.22, 0.5, 0.45, -45), VW, VH, front.sw);
  assert.ok(isRect(side));
  assert.equal(side.sw, front.sw);
  assert.equal(frameFor("right", face(0.12, 0.5, 0.45, -45), VW, VH, front.sw), "少し近づいてください");
});

test("顔が画面の端に寄りすぎると、中央に合わせてもらう", () => {
  assert.equal(frameFor("front", face(0.3, 0.1), VW, VH, null), "頭を画面の中央に合わせてください");
});

test("長さ用の広い写真は、顔を小さめ（28%）にして映像に収める", () => {
  const p = face(0.3);
  const r = wideAround(p, VW, VH);
  assert.ok(r.sx >= 0 && r.sy >= 0 && r.sx + r.sw <= VW + 1e-6 && r.sy + r.sh <= VH + 1e-6);
  assert.ok((p.width * VW) / r.sw <= 0.31);
});

test("640×480 のカメラでも近づく・離れるが矛盾せず切り抜ける", () => {
  const r = frameFor("front", face(0.28, 0.5, 0.52), 640, 480, null);
  assert.ok(isRect(r));
  assert.ok(r.sx >= 0 && r.sy >= 0 && r.sx + r.sw <= 640 && r.sy + r.sh <= 480);
});
