import { test } from "node:test";
import assert from "node:assert/strict";
import { casterScript, splitSentences } from "./caster.ts";

const base = { hour: 8, place: "デモ：台風の日", sky: 968, humidity: 93, maxHumidity: 98, peakHour: 14, hair: 986, alertTitle: "広がり警報", typhoonNo: 3, total: 1954, advice: "毛先にオイルを。低めに結びましょう。" };

test("台風の朝は、あいさつ・下り坂・台風・警報・あと何 hPa・対策の順に読む", () => {
  const s = casterScript(base);
  assert.equal(s[0], "おはようございます。髪予報の時間です。");
  assert.match(s[1], /^今日の空は 968 hPa、低気圧/);
  assert.match(s.join(""), /前髪は午後から下り坂/);
  assert.match(s.join(""), /髪台風 3 号が接近しています/);
  assert.match(s.join(""), /現在、広がり警報が出ています/);
  assert.match(s.join(""), /2026 まで、あと 72 hPa/);
  assert.deepEqual(s.slice(-3), ["対策です。毛先にオイルを。", "低めに結びましょう。", "以上、髪予報でした。"]);
  assert.match(casterScript({ ...base, place: "東京" })[1], /^東京の空は/);
});

test("2026 に届く日は晴れの言い回しで、警報も台風も読まない", () => {
  const s = casterScript({ ...base, place: "東京", hour: 20, sky: 1027, humidity: 34, maxHumidity: 39, hair: 1015, alertTitle: "", typhoonNo: null, total: 2042 });
  assert.equal(s[0], "こんばんは。髪予報の時間です。");
  assert.match(s.join(""), /おおむね晴れる/);
  assert.match(s.join(""), /2026 に届く/);
  assert.doesNotMatch(s.join(""), /台風|が出ています/);
});

test("文を「。」で分ける", () => {
  assert.deepEqual(splitSentences("あ。い！う"), ["あ。", "い！", "う"]);
});
