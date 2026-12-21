import { test } from "node:test";
import assert from "node:assert/strict";
import { ANONYMOUS_NAME, checkEntry } from "./board.ts";

const ok = { id: "0b6f6c2e-1d1b-4c4b-9a43-5f0c7f1f9d2a", name: " そら ", anonymous: false, date: "2026-12-20", sky: 1013, hair: 1008, cared: true };

test("正しい値は前後の空白を取って通す", () => {
  assert.deepEqual(checkEntry(ok, "2026-12-20"), { ...ok, name: "そら" });
});

test("匿名モードはニックネームなしでも通り、名前は匿名に固定される", () => {
  const r = checkEntry({ ...ok, name: "本名", anonymous: true }, "2026-12-20");
  assert.ok(typeof r !== "string");
  assert.equal(r.anonymous, true);
  assert.equal(r.name, ANONYMOUS_NAME);
  const empty = checkEntry({ ...ok, name: "", anonymous: true }, "2026-12-20");
  assert.ok(typeof empty !== "string");
  assert.equal(empty.name, ANONYMOUS_NAME);
});

test("おかしな値は理由の文を返す", () => {
  assert.equal(checkEntry({ ...ok, id: "x" }, "2026-12-20"), "端末の番号が正しくありません");
  assert.equal(checkEntry({ ...ok, name: "   " }, "2026-12-20"), "ニックネームを入れてください");
  assert.equal(checkEntry({ ...ok, name: "あ".repeat(13) }, "2026-12-20"), "ニックネームは 12 文字までです");
  assert.equal(checkEntry({ ...ok, date: "2026-12-19" }, "2026-12-20"), "今日の予報だけ参加できます");
  assert.equal(checkEntry({ ...ok, sky: 1200 }, "2026-12-20"), "空の気圧の値が正しくありません");
  assert.equal(checkEntry({ ...ok, hair: 1013.5 }, "2026-12-20"), "髪の気圧の値が正しくありません");
  assert.equal(checkEntry(null, "2026-12-20"), "送られた内容を読めませんでした");
});

test("制御文字は名前から除き、対策は true のときだけ true", () => {
  const r = checkEntry({ ...ok, name: "そ\u0000ら", cared: "yes" }, "2026-12-20");
  assert.ok(typeof r !== "string");
  assert.equal(r.name, "そら");
  assert.equal(r.cared, false);
});
