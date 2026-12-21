import type { Metadata, Viewport } from "next";
import Script from "next/script";
import { SkyTheme } from "@/components/SkyTheme";
import { TabBar } from "@/components/TabBar";
import { SKY_BOOT_SCRIPT } from "@/lib/timeOfDay";
import "./globals.css";

export const metadata: Metadata = {
  title: "2 × 1013 — 空と髪の気圧予報",
  description: "空と髪の気圧を予報します。合計が 2026 以上なら満点です。",
  appleWebApp: { capable: true, title: "2×1013", statusBarStyle: "black-translucent" },
  icons: { apple: "/apple-touch-icon.png" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#2f6fd0",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // data-time / data-theme は描画前のスクリプトが付けるので、サーバーの HTML と違ってよい
    <html lang="ja" suppressHydrationWarning>
      <head>
        {/* 描画前に時間帯の空を決める。ないと読み込みの一瞬だけ昼の空が見える */}
        <Script id="sky-boot" strategy="beforeInteractive">
          {SKY_BOOT_SCRIPT}
        </Script>
      </head>
      <body>
        <div className="sky-backdrop" aria-hidden="true" />
        <SkyTheme />
        <main>{children}</main>
        <TabBar />
      </body>
    </html>
  );
}
