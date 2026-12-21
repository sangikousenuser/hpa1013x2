import { test } from "node:test";
import assert from "node:assert/strict";
import { hairAlert } from "./alert.ts";
import { mark, monthGrid, streak } from "./achieve.ts";

test("髪の hPa の段階で注意報・警報・特別警報になる", () => {
  const w = { pressure: 1010, humidity: 70 };
  assert.equal(hairAlert(1010, w).level, "none");
  assert.equal(hairAlert(1004, w).title, "うねり注意報");
  assert.equal(hairAlert(989, w).title, "広がり警報");
  assert.equal(hairAlert(960, w).title, "髪爆発特別警報");
});

test("空が低気圧で髪にも発表がある日は髪台風", () => {
  assert.equal(hairAlert(960, { pressure: 968, humidity: 93 }).typhoon, true);
  assert.equal(hairAlert(1010, { pressure: 995, humidity: 60 }).typhoon, false);
});

test("乾燥した日は静電気注意報", () => {
  const a = hairAlert(1015, { pressure: 1027, humidity: 34 });
  assert.equal(a.title, "静電気注意報");
  assert.equal(a.level, "advisory");
});

test("連続日数は今日か昨日から数える", () => {
  const log = { "2026-12-18": "forecast", "2026-12-19": "actual", "2026-12-20": "forecast" } as const;
  assert.equal(streak(log, "2026-12-20"), 3);
  assert.equal(streak(log, "2026-12-21"), 3);
  assert.equal(streak(log, "2026-12-22"), 0);
  assert.equal(streak({ "2026-12-31": "forecast", "2027-01-01": "forecast" }, "2027-01-01"), 2);
});

test("達成は実際、予報、対策の順に優先し、下位の記録で上書きしない", () => {
  const date = "2026-12-20";
  const care = mark({}, date, "care");
  assert.equal(care[date], "care");
  const forecast = mark(care, date, "forecast");
  assert.equal(forecast[date], "forecast");
  assert.equal(mark(forecast, date, "care"), forecast);
  const actual = mark(forecast, date, "actual");
  assert.equal(actual[date], "actual");
  assert.equal(mark(actual, date, "forecast"), actual);
  assert.equal(mark(actual, date, "care"), actual);
  assert.equal(mark(care, date, "actual")[date], "actual");
});

test("月のカレンダーは曜日に合わせて空きを入れる", () => {
  const g = monthGrid(2026, 12);
  assert.equal(g.indexOf("2026-12-01"), 2); // 2026/12/1 は火曜
  assert.equal(g.at(-1), "2026-12-31");
});
