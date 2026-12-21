"use client";

// YouCam は 3 枚とも同じサイズ・各辺 320〜4096px を求めるので、
// 送る前に 3:4 の 960×1280 JPEG に中央で切り抜いて揃える。

const W = 960;
const H = 1280;

export async function normalizePhoto(file: File, name: string): Promise<File> {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  try {
    // カメラ撮影済みなど、すでに 960×1280 の JPEG なら再圧縮せずそのまま送る（画質劣化と待ち時間を省く）
    if (bitmap.width === W && bitmap.height === H && (file.type === "image/jpeg" || file.type === "image/jpg")) {
      return file.name === `${name}.jpg` ? file : new File([file], `${name}.jpg`, { type: "image/jpeg" });
    }
    const scale = Math.max(W / bitmap.width, H / bitmap.height);
    const sw = W / scale;
    const sh = H / scale;
    const sx = (bitmap.width - sw) / 2;
    const sy = (bitmap.height - sh) / 2;

    if (typeof OffscreenCanvas !== "undefined") {
      const canvas = new OffscreenCanvas(W, H);
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.drawImage(bitmap, sx, sy, sw, sh, 0, 0, W, H);
        const blob = await canvas.convertToBlob({ type: "image/jpeg", quality: 0.9 });
        return new File([blob], `${name}.jpg`, { type: "image/jpeg" });
      }
    }
    const canvas = document.createElement("canvas");
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("画像を処理できませんでした");
    ctx.drawImage(bitmap, sx, sy, sw, sh, 0, 0, W, H);
    const blob = await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("画像を処理できませんでした"))), "image/jpeg", 0.9),
    );
    return new File([blob], `${name}.jpg`, { type: "image/jpeg" });
  } finally {
    bitmap.close();
  }
}
