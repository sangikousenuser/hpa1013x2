import { test } from "node:test";
import assert from "node:assert/strict";
import { extraMinutes, formatClock, MAX_EXTRA, wakePlan } from "./wake.ts";

test("1013 以上の髪は直す時間が要らない", () => {
  assert.equal(extraMinutes(1013), 0);
  assert.equal(extraMinutes(1020), 0);
});

test("1 hPa 下がるごとに約 1 分、5 分きざみ", () => {
  assert.equal(extraMinutes(994), 20);
  assert.equal(extraMinutes(1003), 10);
  assert.equal(extraMinutes(1012), 0);
});

test("長い髪ほど時間がかかり、上限は 45 分", () => {
  assert.equal(extraMinutes(994, "ショート"), 15);
  assert.equal(extraMinutes(994, "ロング"), 30);
  assert.equal(extraMinutes(900, "ロング"), MAX_EXTRA);
});

test("いつもの時間から逆算する", () => {
  assert.deepEqual(wakePlan(994, "07:00"), { usual: "7:00", wakeAt: "6:40", extra: 20 });
  assert.deepEqual(wakePlan(1015, "06:30"), { usual: "6:30", wakeAt: "6:30", extra: 0 });
});

test("日をまたいでも時計の表記に戻す", () => {
  assert.equal(wakePlan(980, "00:10").wakeAt, "23:35");
  assert.equal(formatClock(-30), "23:30");
  assert.equal(wakePlan(994, "おかしな値").usual, "7:00");
});
