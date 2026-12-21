"use client";

// みんなの髪気圧ランキング（このサービスを使った人どうし）。
// ニックネームまたは匿名モードで参加でき、以後は予報が決まるたび・対策を切り替えるたびに自動で送り直す。

import Link from "next/link";
import { useEffect, useState } from "react";
import { ANONYMOUS_NAME, NAME_MAX, type BoardResponse, type BoardRow } from "@/lib/board";
import { postBoard } from "@/lib/boardClient";
import { signed } from "@/lib/format";
import { TARGET } from "@/lib/hpa";
import { loadBoardDraft, loadBoardMe, saveBoardMe, type BoardDraft, type BoardMe } from "@/lib/store";
import { BoardJoinForm } from "./BoardJoin";

const today = () => new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Tokyo" }).format(new Date());

export function PeopleBoard() {
  const [me, setMe] = useState<BoardMe | null>(null);
  const [draft, setDraft] = useState<BoardDraft | null>(null);
  const [board, setBoard] = useState<BoardResponse | null>(null);
  const [busy, setBusy] = useState(false);
  const [editingName, setEditingName] = useState(false);
  const [nextName, setNextName] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    const m = loadBoardMe();
    const d = loadBoardDraft();
    setMe(m);
    setDraft(d && d.date === today() ? d : null);
    fetch(`/api/board${m ? `?id=${encodeURIComponent(m.id)}` : ""}`)
      .then(async (r) => {
        const json = await r.json();
        if (!r.ok || !Array.isArray(json.rows)) throw new Error(json.error ?? "ランキングを読み込めませんでした");
        setBoard(json as BoardResponse);
      })
      .catch((err: Error) => setError(err.message || "ランキングを読み込めませんでした"));
  }, []);

  const updateIdentity = async (anonymous: boolean, nickname: string) => {
    if (!me) return;
    const updated: BoardMe = {
      id: me.id,
      name: anonymous ? me.name : nickname,
      anonymous,
    };
    const current = draft ?? (board?.me ? { date: board.date, sky: board.me.sky, hair: board.me.hair, cared: board.me.cared } : null);
    setBusy(true);
    setError("");
    try {
      if (current && current.date === today()) {
        const res = await postBoard({
          id: updated.id,
          name: anonymous ? ANONYMOUS_NAME : nickname,
          anonymous,
          ...current,
        });
        setBoard(res);
      }
      saveBoardMe(updated);
      setMe(updated);
      setEditingName(false);
    } catch (err) {
      setError((err as Error).message || "設定を更新できませんでした");
    } finally {
      setBusy(false);
    }
  };

  const toggleAnonymous = (on: boolean) => {
    if (!me) return;
    if (on) {
      void updateIdentity(true, me.name);
      return;
    }
    // すでに保存されたニックネームがあればそのまま戻し、なければ入力欄を開く
    const saved = me.name && me.name !== ANONYMOUS_NAME ? me.name : "";
    if (saved) {
      void updateIdentity(false, saved);
    } else {
      setNextName("");
      setEditingName(true);
    }
  };

  const saveNickname = (e: React.FormEvent) => {
    e.preventDefault();
    if (!nextName.trim()) return;
    void updateIdentity(false, nextName.trim());
  };

  const leave = async () => {
    if (!me) return;
    await fetch(`/api/board?id=${encodeURIComponent(me.id)}`, { method: "DELETE" }).catch(() => {});
    saveBoardMe(null);
    setMe(null);
    setEditingName(false);
    setBoard((b) => b && { ...b, count: b.count - (b.me ? 1 : 0), rows: b.rows.filter((r) => !r.mine), me: null });
  };

  const isAnon = me?.anonymous === true;

  return (
    <>
      {me && board?.me ? (
        <section className="card rank-summary is-single">
          <p>
            <small>{isAnon ? "今日のあなたの順位（匿名）" : `${me.name} さんの今日の順位`}</small>
            <b>
              {board.me.rank} 位 <span className="rank-total">/ {board.count} 人</span>
            </b>
            <span className="rank-total">
              {board.me.sky} ＋ {board.me.hair} ＝ {board.me.total}
            </span>
          </p>
          <label className="care board-anon">
            <input type="checkbox" switch="" checked={isAnon && !editingName} disabled={busy} onChange={(e) => toggleAnonymous(e.target.checked)} />
            <span>匿名モード</span>
          </label>
          {editingName && (
            <form className="board-rename" onSubmit={saveNickname}>
              <input
                value={nextName}
                onChange={(e) => setNextName(e.target.value)}
                maxLength={NAME_MAX}
                required
                placeholder="ニックネーム（12文字まで）"
                autoComplete="nickname"
              />
              <button type="submit" className="button button-filled" disabled={busy || !nextName.trim()}>
                {busy ? "変更中…" : "表示名を変更"}
              </button>
            </form>
          )}
          <p className="rank-note">予報タブで今日の予報が決まるたび・対策を切り替えるたびに、自動で更新します。</p>
        </section>
      ) : me ? (
        <section className="card">
          <p className="caption">今日の結果はまだ送られていません。予報タブで実際の天気の予報を出すと入ります。</p>
          <label className="care board-anon">
            <input type="checkbox" switch="" checked={isAnon && !editingName} disabled={busy} onChange={(e) => toggleAnonymous(e.target.checked)} />
            <span>匿名モード</span>
          </label>
          {editingName && (
            <form className="board-rename" onSubmit={saveNickname}>
              <input
                value={nextName}
                onChange={(e) => setNextName(e.target.value)}
                maxLength={NAME_MAX}
                required
                placeholder="ニックネーム（12文字まで）"
                autoComplete="nickname"
              />
              <button type="submit" className="button button-filled" disabled={busy || !nextName.trim()}>
                {busy ? "変更中…" : "表示名を変更"}
              </button>
            </form>
          )}
        </section>
      ) : (
        <section className="card board-join">
          <h2 className="caption">ランキングに参加する</h2>
          {draft ? (
            <BoardJoinForm
              draft={draft}
              onJoined={(res, joinedMe) => {
                setBoard(res);
                setMe(joinedMe);
              }}
            />
          ) : (
            <>
              <p className="rank-note">
                <Link href="/">予報タブ</Link>で、実際の天気（デモ天気ではない）の今日の予報を出すと参加できます。
              </p>
              <p className="rank-note">送るのは表示名と今日の空・髪の hPa だけです。匿名モードでも参加できます。</p>
            </>
          )}
        </section>
      )}
      {error && <p className="error">{error}</p>}

      {board && board.rows.length > 0 && (
        <section className="card rank-list" aria-label="みんなの順位">
          <ol>
            {board.rows.map((r, i) => (
              <PersonRow key={`${r.rank}-${i}`} r={r} />
            ))}
          </ol>
        </section>
      )}
      {board && board.rows.length === 0 && <p className="footnote">今日はまだ誰も参加していません。</p>}
      {me && (
        <button type="button" className="text-button" onClick={leave}>
          参加をやめる（記録を消す）
        </button>
      )}
    </>
  );
}

function PersonRow({ r }: { r: BoardRow }) {
  const achieved = r.total >= TARGET;
  const cls = [achieved && "is-achieved", r.mine && "is-mine"].filter(Boolean).join(" ") || undefined;
  const sub = [r.mine && "あなた", r.cared && "対策あり"].filter(Boolean).join("・");
  return (
    <li className={cls}>
      <span className="rank-no">{r.rank}</span>
      <span className="rank-city">
        {r.anonymous ? ANONYMOUS_NAME : r.name}
        {sub && <small className="rank-sub">{sub}</small>}
      </span>
      <span className="rank-eq">
        <span>
          {r.sky} ＋ {r.hair} ＝ <b>{r.total}</b>
        </span>
      </span>
      <span className={achieved ? "rank-gap high" : "rank-gap low"}>{achieved ? "到達" : signed(r.total - TARGET)}</span>
    </li>
  );
}
