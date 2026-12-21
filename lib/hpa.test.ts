import assert from "node:assert/strict";
import { test } from "node:test";
import { careBoost, computeHairHpa, humidityLoad, ruleAdvice, lengthFromTerm, observedHairHpa, scoreOf, thicknessFromDensity, updateOffset, type HairProfile } from "./hpa.ts";

const straight: HairProfile = { curlIndex: 0, typeLabel: "", frizzLevel: 0, thickness: "普通", length: "ミディアム", offset: 0, source: "manual", createdAt: "" };
const curly: HairProfile = { ...straight, curlIndex: 8, frizzLevel: 3, thickness: "細い", length: "ロング" };

test("乾いた日の直毛は 1013 を超える", () => {
  assert.ok(computeHairHpa(straight, { pressure: 1020, humidity: 40 }).hairHpa > 1013);
});

test("湿度の影響は 50% から 90% まで直線的に増える", () => {
  assert.deepEqual([0, 50, 65, 70, 85, 90, 100].map(humidityLoad), [0, 0, 0.375, 0.5, 0.875, 1, 1]);
});

test("気圧だけが変わっても髪の予報・対策・回復量は変わらない", () => {
  const low = { pressure: 968, humidity: 70 };
  const high = { pressure: 1030, humidity: 70 };
  const a = computeHairHpa(straight, low);
  const b = computeHairHpa(straight, high);
  assert.deepEqual(a, b);
  assert.equal(a.swelling, 0.2);
  assert.equal(a.hairHpa, 1009);
  assert.equal(careBoost(a), 5);
  assert.equal(ruleAdvice(straight, low, a), ruleAdvice(straight, high, b));
  assert.equal(careBoost(computeHairHpa(curly, { ...low, humidity: 50 })), 0);
});

test("高湿度の日のくせ毛は大きく下がる", () => {
  const h = computeHairHpa(curly, { pressure: 968, humidity: 93 }).hairHpa;
  assert.ok(h < 970, `got ${h}`);
});

test("湿度が上がるほど髪の hPa は下がる", () => {
  const a = computeHairHpa(curly, { pressure: 1010, humidity: 50 }).hairHpa;
  const b = computeHairHpa(curly, { pressure: 1010, humidity: 85 }).hairHpa;
  assert.ok(b < a);
});

test("合計が 2026 以上なら満点、足りない分は減点", () => {
  assert.equal(scoreOf(1013, 1013).score, 100);
  assert.deepEqual(scoreOf(998, 1004), { sky: 998, hair: 1004, total: 2002, gap: -24, score: 76 });
});

test("「今夜の髪」の記録に合わせて予報の調整値が変わる", () => {
  assert.equal(updateOffset(0, 1000, 980), -6);
});

test("実際の髪は髪質ごとの基準から広がり 1 段階につき 15 hPa 下がる", () => {
  assert.deepEqual([0, 1, 2, 3].map((level) => observedHairHpa(straight, level)), [1018, 1003, 988, 973]);
  assert.equal(observedHairHpa(curly, 0), 1008);
  assert.equal(observedHairHpa(curly, 3), 963);
  assert.equal(observedHairHpa({ ...straight, curlIndex: 1, offset: 5 }, 0), 1017);
});

test("YouCam の長さと密度をアプリの段階にそろえる", () => {
  assert.equal(lengthFromTerm("ear length"), "ショート");
  assert.equal(lengthFromTerm("above chest"), "ミディアム");
  assert.equal(lengthFromTerm("Above chest or longer"), "セミロング");
  assert.equal(lengthFromTerm("long hair"), "ロング");
  assert.equal(lengthFromTerm("unknown"), null);
  assert.equal(thicknessFromDensity(1), "細い");
  assert.equal(thicknessFromDensity(3), "普通");
  assert.equal(thicknessFromDensity(4), "太い");
});

test("対策の目安は膨らみの半分で、乾いた日は 0", () => {
  assert.equal(careBoost({ swelling: 0 }), 0);
  assert.equal(careBoost({ swelling: 0.6 }), 14);
});
