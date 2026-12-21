import { test } from "node:test";
import assert from "node:assert/strict";
import { frameScore, sweepDone, zoneOf } from "./sweep.ts";

const pose = (yaw: number, extra: Partial<{ pitch: number; roll: number }> = {}) => ({ yaw, pitch: 0, roll: 0, width: 0.3, cx: 0.5, cy: 0.5, ...extra });

test("向きで正面・右・左を分ける（本人の右を向くと yaw は負）", () => {
  assert.equal(zoneOf(pose(3)), "front");
  assert.equal(zoneOf(pose(-38)), "right");
  assert.equal(zoneOf(pose(38)), "left");
  assert.equal(zoneOf(pose(18)), null);
  assert.equal(zoneOf(pose(-65)), null);
});

test("止まっている場面ほど、目標の角度に近いほどよい", () => {
  assert.ok(frameScore("right", pose(-38), 0) > frameScore("right", pose(-38), 120));
  assert.ok(frameScore("right", pose(-38), 0) > frameScore("right", pose(-28), 0));
  assert.ok(frameScore("front", pose(1), 0) > frameScore("front", pose(6), 0));
});

test("3 つそろって、正面に戻りはじめるか少し待ったら終える", () => {
  const found = { front: 0, right: 1000, left: 2000 };
  assert.equal(sweepDone({ front: 0, right: 1000 }, 5000, pose(0)), false);
  assert.equal(sweepDone(found, 2100, pose(50)), false);
  assert.equal(sweepDone(found, 2400, pose(10)), true);
  assert.equal(sweepDone(found, 3300, pose(50)), true);
});
