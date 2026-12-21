"use client";

// シェアカード。押すと今日のカードの画像を作ってシートで見せ、「シェア」で端末の共有シート（LINE・X・インスタなど）、
// 使えない端末では「画像を保存」で PNG を保存する。

import { useEffect, useState } from "react";
import type { Score } from "@/lib/hpa";
import type { ShareContent } from "@/lib/share";
import { drawShareCard } from "@/lib/shareCard";
import { ShareIcon } from "./Icons";
import { Sheet } from "./Sheet";

export function ShareButton({ score, content, date }: { score: Score; content: ShareContent; date: string }) {
  const [open, setOpen] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [url, setUrl] = useState("");
  const [error, setError] = useState("");

  // 開いたときに描く。数字や文言が変わったら描き直す（毎回作り直される props でなく中身で見る）
  const key = JSON.stringify([score, content]);
  useEffect(() => {
    if (!open) return;
    let alive = true;
    let made = "";
    drawShareCard(score, content)
      .then((blob) => {
        if (!alive) return;
        made = URL.createObjectURL(blob);
        setFile(new File([blob], `2x1013hpa-${date}.png`, { type: "image/png" }));
        setUrl(made);
      })
      .catch((e: Error) => alive && setError(e.message));
    return () => {
      alive = false;
      if (made) URL.revokeObjectURL(made);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- key が score と content の中身
  }, [open, key, date]);

  const canShare = Boolean(file && navigator.canShare?.({ files: [file] }));

  const share = async () => {
    if (!file) return;
    try {
      await navigator.share({ files: [file], text: content.text });
    } catch (e) {
      // 共有シートを閉じただけのときは何もしない
      if ((e as Error).name !== "AbortError") setError("シェアできませんでした。画像を保存してから投稿してください。");
    }
  };

  return (
    <>
      <button
        type="button"
        className="link-button"
        onClick={() => {
          // 前に作った画像（閉じたときに破棄済み）を出さない
          setUrl("");
          setFile(null);
          setOpen(true);
        }}
      >
        <ShareIcon />
        シェア
      </button>
      <Sheet
        title="シェアカード"
        open={open}
        onClose={() => {
          setOpen(false);
          setError("");
        }}
      >
        <div className="share-preview">{url ? <img src={url} alt={content.text} /> : <p className="share-making">カードを作っています…</p>}</div>
        {error && <p className="error">{error}</p>}
        <div className="button-row">
          {canShare && (
            <button type="button" className="button button-filled" onClick={share}>
              シェア
            </button>
          )}
          {url && (
            <a className={canShare ? "button button-glass glass glass-interactive" : "button button-filled"} href={url} download={file?.name}>
              画像を保存
            </a>
          )}
        </div>
      </Sheet>
    </>
  );
}
