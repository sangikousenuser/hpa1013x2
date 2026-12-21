// シェアカードの画像（1080 × 1350、SNS の縦長）をブラウザーの canvas で描く。
// 2026 に届いた日は金色、届かない日は空の色。真ん中に空と髪の 1013 hPa の等圧線が 2 本走り、届くと 1 本に重なる。

import type { Score } from "./hpa";
import type { ShareContent } from "./share";

const W = 1080;
const H = 1350;
const ROUNDED = 'ui-rounded, "SF Pro Rounded", "Hiragino Maru Gothic ProN", system-ui, sans-serif';
const SANS = '-apple-system, "Hiragino Sans", "Hiragino Kaku Gothic ProN", system-ui, sans-serif';

const font = (weight: number, size: number, family = ROUNDED) => `${weight} ${size}px ${family}`;

function wave(ctx: CanvasRenderingContext2D, y: number, phase: number) {
  ctx.beginPath();
  for (let x = -20; x <= W + 20; x += 10) {
    const v = y + Math.sin((x / W) * Math.PI * 3 + phase) * 22;
    if (x === -20) ctx.moveTo(x, v);
    else ctx.lineTo(x, v);
  }
  ctx.stroke();
}

export async function drawShareCard(score: Score, c: ShareContent): Promise<Blob> {
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;
  // 端末のフォントが読み込まれてから描く
  await document.fonts?.ready;

  const low = score.sky < 1013;
  const bg = ctx.createLinearGradient(0, 0, W * 0.3, H);
  if (c.achieved) {
    bg.addColorStop(0, "#fff3c4");
    bg.addColorStop(0.5, "#f6c544");
    bg.addColorStop(1, "#d99a0b");
  } else if (low) {
    // 白い文字が読めるよう、アプリの空より下のほうを濃くする
    bg.addColorStop(0, "#34495f");
    bg.addColorStop(0.6, "#647b92");
    bg.addColorStop(1, "#8fa2b6");
  } else {
    bg.addColorStop(0, "#2a63c0");
    bg.addColorStop(0.6, "#5592da");
    bg.addColorStop(1, "#86b3e6");
  }
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  const ink = c.achieved ? "#3d2a00" : "#ffffff";
  const sub = c.achieved ? "rgb(61 42 0 / 70%)" : "rgb(255 255 255 / 80%)";
  ctx.textBaseline = "alphabetic";

  // 上：アプリ名と日付
  ctx.fillStyle = sub;
  ctx.font = font(800, 40);
  ctx.textAlign = "left";
  ctx.fillText("2 × 1013 hPa", 80, 130);
  ctx.font = font(600, 36, SANS);
  ctx.fillText(c.dateLine, 80, 185);

  // 真ん中：空 ＋ 髪 ＝ 合計。数字の幅を測って、左右 80px の内側に収まる大きさにする
  const nums = [score.sky, score.hair, score.total].map(String);
  let size = 150;
  const widthAt = (s: number) => {
    ctx.font = font(800, s);
    const w = nums.map((n) => ctx.measureText(n).width);
    ctx.font = font(600, s * 0.6);
    const op = ctx.measureText("＋").width;
    return { w, op, gap: s * 0.12 };
  };
  let m = widthAt(size);
  const total = (x: typeof m) => x.w.reduce((a, b) => a + b, 0) + x.op * 2 + x.gap * 4;
  while (total(m) > W - 160 && size > 80) m = widthAt((size -= 4));
  // 左から順に並べ、それぞれの中心を求める
  let x = (W - total(m)) / 2;
  const centers: number[] = [];
  const ops: number[] = [];
  m.w.forEach((w, i) => {
    centers.push(x + w / 2);
    x += w + m.gap;
    if (i < 2) {
      ops.push(x + m.op / 2);
      x += m.op + m.gap;
    }
  });
  ctx.textAlign = "center";
  ctx.fillStyle = sub;
  ctx.font = font(700, 40, SANS);
  ["今日の空", "髪", "合計"].forEach((t, i) => ctx.fillText(t, centers[i], 380));
  ctx.fillStyle = ink;
  ctx.font = font(800, size);
  nums.forEach((n, i) => ctx.fillText(n, centers[i], 520));
  ctx.fillStyle = sub;
  ctx.font = font(600, size * 0.6);
  ctx.fillText("＋", ops[0], 505);
  ctx.fillText("＝", ops[1], 505);

  // 2 本の 1013 hPa 等圧線。足りない分だけ髪の線が下にずれる
  const top = 700;
  const off = c.achieved ? 0 : Math.min(220, (2026 - score.total) * 3);
  ctx.lineCap = "round";
  if (c.achieved) {
    ctx.save();
    ctx.shadowColor = "rgb(255 255 255 / 90%)";
    ctx.shadowBlur = 30;
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 10;
    wave(ctx, top + 60, 0);
    ctx.restore();
    ctx.fillStyle = ink;
    ctx.font = font(800, 34);
    ctx.textAlign = "right";
    ctx.fillText("1013 × 2 = 2026", W - 80, top + 20);
  } else {
    ctx.strokeStyle = "rgb(255 255 255 / 75%)";
    ctx.lineWidth = 6;
    ctx.setLineDash([26, 16]);
    wave(ctx, top, 0);
    wave(ctx, top + off, 0);
    ctx.setLineDash([]);
    ctx.fillStyle = sub;
    ctx.font = font(800, 30);
    ctx.textAlign = "right";
    ctx.fillText("空 1013", W - 80, top - 40);
    ctx.textAlign = "left";
    ctx.fillText("髪 1013", 80, top + off + 60);
  }

  // 下：見出しと補足
  ctx.fillStyle = ink;
  ctx.textAlign = "center";
  ctx.font = font(800, 130);
  ctx.fillText(c.headline, W / 2, 1110);
  if (c.note) {
    ctx.fillStyle = sub;
    ctx.font = font(700, 40, SANS);
    ctx.fillText(c.note, W / 2, 1180);
  }
  ctx.fillStyle = sub;
  ctx.font = font(600, 32, SANS);
  ctx.fillText("空と髪、2つの気圧  #2x1013hPa", W / 2, H - 70);

  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("画像を作れませんでした"))), "image/png"));
}
