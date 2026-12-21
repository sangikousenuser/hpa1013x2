"use client";

import { useEffect, useId, useRef } from "react";
import { XMark } from "./Icons";

/**
 * iOS 26 の中くらいの高さのシート。背景は Liquid Glass。
 * 背景（::backdrop）を押すか Esc で閉じる。
 */
export function Sheet({ title, open, onClose, children }: { title: string; open: boolean; onClose: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      className="sheet glass"
      aria-labelledby={titleId}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === e.currentTarget) ref.current?.close();
      }}
    >
      <div className="sheet-body">
        <header className="sheet-head">
          <h2 id={titleId}>{title}</h2>
          <button type="button" className="sheet-close" aria-label="閉じる" onClick={() => ref.current?.close()}>
            <XMark />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  );
}
