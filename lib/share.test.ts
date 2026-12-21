import { test } from "node:test";
import assert from "node:assert/strict";
import { scoreOf } from "./hpa.ts";
import { shareContent } from "./share.ts";

test("届かない日は「あと N hPa」と警報を載せる", () => {
  const c = shareContent({ date: "2026-12-20", place: "デモ：台風の日", score: scoreOf(968, 986), alertTitle: "広がり警報", cared: false }, "12/20(日)");
  assert.equal(c.achieved, false);
  assert.equal(c.headline, "あと 72 hPa");
  assert.equal(c.dateLine, "12/20(日) ・ デモ・台風の日");
  assert.equal(c.note, "広がり警報");
  assert.equal(c.text, "今日の空 968 ＋ 髪 986 ＝ 1954。2026 まであと 72 hPa。 #2x1013hPa");
});

test("2026 に届いた日は達成の見出しにする", () => {
  const c = shareContent({ date: "2026-12-20", place: "東京", score: scoreOf(1027, 1012), alertTitle: "", cared: true }, "12/20(日)");
  assert.equal(c.achieved, true);
  assert.equal(c.headline, "2026 達成！");
  assert.equal(c.note, "対策あり");
  assert.match(c.text, /＝ 2039。2026 に届いた！/);
});
