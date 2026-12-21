// みんなの髪気圧ランキング（このサービスを使った人どうし）の決まりごと。サーバーと画面の両方で使う。
// 送るのはニックネームと今日の空・髪の hPa だけ。写真・髪質・場所は送らない。

export type BoardEntry = {
  /** 端末ごとのランダムな番号（localStorage に保存） */
  id: string;
  name: string;
  /** 匿名モードで参加しているなら true（表示は「匿名」） */
  anonymous: boolean;
  date: string;
  sky: number;
  hair: number;
  /** 「対策をした」がオンなら true */
  cared: boolean;
};

export type BoardRow = { name: string; anonymous: boolean; sky: number; hair: number; total: number; cared: boolean; rank: number; mine: boolean };

export type BoardResponse = { date: string; count: number; rows: BoardRow[]; me: BoardRow | null };

export const NAME_MAX = 12;
export const ANONYMOUS_NAME = "匿名";
/** 一覧に出す人数 */
export const BOARD_LIMIT = 30;

/** 送られた値を確かめる。おかしければ理由の文を返す */
export function checkEntry(body: unknown, today: string): BoardEntry | string {
  if (!body || typeof body !== "object") return "送られた内容を読めませんでした";
  const b = body as Record<string, unknown>;
  const id = typeof b.id === "string" ? b.id : "";
  if (!/^[a-z0-9-]{8,64}$/.test(id)) return "端末の番号が正しくありません";
  const anonymous = b.anonymous === true;
  // 匿名モードなら名前を保存せず固定表示にする。通常時は制御文字を除き前後の空白を取る
  let name = ANONYMOUS_NAME;
  if (!anonymous) {
    name = (typeof b.name === "string" ? b.name : "").replace(/\p{Cc}/gu, "").trim();
    if (!name) return "ニックネームを入れてください";
    if ([...name].length > NAME_MAX) return `ニックネームは ${NAME_MAX} 文字までです`;
  }
  if (b.date !== today) return "今日の予報だけ参加できます";
  const sky = Number(b.sky);
  const hair = Number(b.hair);
  // 実際にありうる範囲（空は観測史上の値、髪は計算式が出せる範囲）
  if (!Number.isInteger(sky) || sky < 870 || sky > 1090) return "空の気圧の値が正しくありません";
  if (!Number.isInteger(hair) || hair < 900 || hair > 1100) return "髪の気圧の値が正しくありません";
  return { id, name, anonymous, date: today, sky, hair, cared: b.cared === true };
}

/** 端末の番号を作る（ランキングに参加したときに 1 回だけ） */
export const newBoardId = () => crypto.randomUUID();
