"use client";

// ランキング参加フォームと、計測後に出す「ランキングに追加しますか？」シート。
// 匿名モードをオンにするとニックネームなしで「匿名」として参加できる。

import Link from "next/link";
import { useEffect, useState } from "react";
import { ANONYMOUS_NAME, NAME_MAX, newBoardId, type BoardResponse } from "@/lib/board";
import { postBoard } from "@/lib/boardClient";
import { TARGET } from "@/lib/hpa";
import { saveBoardDraft, saveBoardMe, type BoardDraft, type BoardMe } from "@/lib/store";
import { Sheet } from "./Sheet";

export function BoardJoinForm({
  draft,
  onJoined,
  submitLabel = "今日の結果で参加する",
  onCancel,
}: {
  draft: BoardDraft;
  onJoined: (board: BoardResponse, me: BoardMe) => void;
  submitLabel?: string;
  onCancel?: () => void;
}) {
  const [anonymous, setAnonymous] = useState(false);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const total = draft.sky + draft.hair;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!anonymous && !name.trim()) return;
    setBusy(true);
    setError("");
    const id = newBoardId();
    const displayName = anonymous ? ANONYMOUS_NAME : name.trim();
    const me: BoardMe = { id, name: displayName, anonymous };
    try {
      saveBoardDraft(draft);
      const res = await postBoard({ id, name: displayName, anonymous, ...draft });
      saveBoardMe(me);
      onJoined(res, me);
    } catch (err) {
      setError((err as Error).message || "ランキングに追加できませんでした");
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="board-form" onSubmit={submit}>
      <p className="board-draft">
        今日のあなた：{draft.sky} ＋ {draft.hair} ＝ <b>{total}</b>
        {total >= TARGET && <small className="high">2026 達成！</small>}
        {draft.cared && <small>（対策あり）</small>}
      </p>
      <label className="care board-anon">
        <input type="checkbox" switch="" checked={anonymous} onChange={(e) => setAnonymous(e.target.checked)} />
        <span>匿名モードで参加</span>
      </label>
      {anonymous ? (
        <p className="rank-note">一覧には「{ANONYMOUS_NAME}」と表示されます。ニックネームは不要です。</p>
      ) : (
        <label className="board-name">
          <span>ニックネーム</span>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={NAME_MAX}
            required
            placeholder="例：くせ毛のそら"
            autoComplete="nickname"
          />
        </label>
      )}
      {error && <p className="error">{error}</p>}
      <button type="submit" className="button button-filled" disabled={busy || (!anonymous && !name.trim())}>
        {busy ? "送っています…" : submitLabel}
      </button>
      {onCancel && (
        <button type="button" className="text-button" onClick={onCancel}>
          今はしない
        </button>
      )}
      <p className="rank-note">送るのは表示名と今日の空・髪の hPa だけです。写真・髪質・場所は送りません。</p>
    </form>
  );
}

export function BoardJoinSheet({
  open,
  onClose,
  draft,
}: {
  open: boolean;
  onClose: () => void;
  draft: BoardDraft | null;
}) {
  const [joined, setJoined] = useState<{ board: BoardResponse; me: BoardMe } | null>(null);

  useEffect(() => {
    if (open) setJoined(null);
  }, [open]);

  return (
    <Sheet title={joined ? "ランキングに追加しました" : "ランキングに追加しますか？"} open={open} onClose={onClose}>
      {joined ? (
        <div className="board-done">
          {joined.board.me && (
            <p className="board-rank">
              <small>{joined.me.anonymous ? "今日のあなたの順位（匿名）" : `${joined.me.name} さんの今日の順位`}</small>
              <b>
                {joined.board.me.rank} 位 <span>/ {joined.board.count} 人</span>
              </b>
            </p>
          )}
          <p className="sheet-note">以後は予報や対策が変わるたびに自動で更新されます。ランキング画面からいつでも匿名切替や参加取り消しができます。</p>
          <Link href="/ranking" className="button button-filled" onClick={onClose}>
            みんなのランキングを見る
          </Link>
          <button type="button" className="text-button" onClick={onClose}>
            閉じる
          </button>
        </div>
      ) : draft ? (
        <BoardJoinForm
          draft={draft}
          submitLabel="ランキングに追加する"
          onCancel={onClose}
          onJoined={(board, me) => setJoined({ board, me })}
        />
      ) : null}
    </Sheet>
  );
}
