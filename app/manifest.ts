import type { MetadataRoute } from "next";

// ホーム画面に追加すると、ブラウザのバーのないアプリとして開く（PWA）
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "2 × 1013 — 空と髪の気圧予報",
    short_name: "2×1013",
    description: "空と髪の気圧を予報します。合計が 2026 以上なら満点です。",
    lang: "ja",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#2f6fd0",
    theme_color: "#2f6fd0",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
