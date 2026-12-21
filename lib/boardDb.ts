// みんなのランキングを入れる SQLite。Node の内蔵 sqlite を使い、ファイルはこのアプリの data/board.sqlite に置く。
// このファイルはサーバー（API）からだけ読み込む。

import { mkdirSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { ANONYMOUS_NAME, BOARD_LIMIT, type BoardEntry, type BoardResponse, type BoardRow } from "./board";

let db: DatabaseSync | null = null;

function open() {
  if (db) return db;
  const dir = process.env.BOARD_DIR ?? path.join(process.cwd(), "data");
  mkdirSync(dir, { recursive: true });
  db = new DatabaseSync(path.join(dir, "board.sqlite"));
  db.exec(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS entries (
      id TEXT NOT NULL,
      date TEXT NOT NULL,
      name TEXT NOT NULL,
      anonymous INTEGER NOT NULL DEFAULT 0,
      sky INTEGER NOT NULL,
      hair INTEGER NOT NULL,
      cared INTEGER NOT NULL,
      updated_at TEXT NOT NULL,
      PRIMARY KEY (id, date)
    );
    CREATE INDEX IF NOT EXISTS entries_by_day ON entries (date, sky, hair);
  `);
  // 既存の DB に anonymous 列がない場合でもそのまま動くように足しておく
  try {
    db.exec("ALTER TABLE entries ADD COLUMN anonymous INTEGER NOT NULL DEFAULT 0");
  } catch {}
  return db;
}

/** 同じ端末・同じ日は上書きする（対策をした・天気が更新された・匿名切替 など） */
export function upsertEntry(e: BoardEntry) {
  open()
    .prepare(
      `INSERT INTO entries (id, date, name, anonymous, sky, hair, cared, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (id, date) DO UPDATE SET name = excluded.name, anonymous = excluded.anonymous, sky = excluded.sky, hair = excluded.hair, cared = excluded.cared, updated_at = excluded.updated_at`,
    )
    .run(e.id, e.date, e.anonymous ? ANONYMOUS_NAME : e.name, e.anonymous ? 1 : 0, e.sky, e.hair, e.cared ? 1 : 0, new Date().toISOString());
}

type Row = { id: string; name: string; anonymous: number; sky: number; hair: number; cared: number; rank: number };

/** その日の上位と、自分の順位。合計が同じなら先に参加した人が上 */
export function readBoard(date: string, myId: string | null): BoardResponse {
  const d = open();
  const ranked = `
    SELECT id, name, anonymous, sky, hair, cared,
           RANK() OVER (ORDER BY sky + hair DESC) AS rank
    FROM entries WHERE date = ?`;
  const toRow = (r: Row): BoardRow => ({
    name: r.anonymous === 1 ? ANONYMOUS_NAME : r.name,
    anonymous: r.anonymous === 1,
    sky: r.sky,
    hair: r.hair,
    total: r.sky + r.hair,
    cared: r.cared === 1,
    rank: r.rank,
    mine: r.id === myId,
  });
  const rows = (d.prepare(`${ranked} ORDER BY rank, rowid LIMIT ?`).all(date, BOARD_LIMIT) as Row[]).map(toRow);
  const me = myId ? (d.prepare(`SELECT * FROM (${ranked}) WHERE id = ?`).get(date, myId) as Row | undefined) : undefined;
  const { n } = d.prepare("SELECT COUNT(*) AS n FROM entries WHERE date = ?").get(date) as { n: number };
  return { date, count: n, rows, me: me ? toRow(me) : null };
}

/** 参加をやめたら、その端末の記録をすべて消す */
export function deleteEntries(id: string) {
  open().prepare("DELETE FROM entries WHERE id = ?").run(id);
}
