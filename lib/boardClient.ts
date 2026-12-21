// みんなのランキングへ送る（画面から使う）。参加していなければ何もしない。

import { ANONYMOUS_NAME, type BoardEntry, type BoardResponse } from "./board";
import { loadBoardMe, saveBoardDraft, type BoardDraft } from "./store";

export async function postBoard(entry: BoardEntry): Promise<BoardResponse> {
  const res = await fetch("/api/board", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(entry) });
  const json = await res.json();
  if (!res.ok) throw new Error(json.error ?? "ランキングに送れませんでした");
  return json as BoardResponse;
}

/** 実際の天気の今日の予報が決まったとき・対策を切り替えたときに呼ぶ。端末に覚えておき、参加していれば送り直す */
export function syncBoard(day: BoardDraft) {
  saveBoardDraft(day);
  const me = loadBoardMe();
  if (!me) return;
  const anonymous = me.anonymous === true;
  postBoard({ id: me.id, name: anonymous ? ANONYMOUS_NAME : me.name, anonymous, ...day }).catch(() => {});
}
