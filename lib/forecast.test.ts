import assert from "node:assert/strict";
import { test } from "node:test";
import { POST } from "../app/api/forecast/route.ts";

const profile = { curlIndex: 0, frizzLevel: 0, thickness: "普通", length: "ミディアム", offset: 0 };
const day = { date: "2028-02-29", humidity: 70, pressure: 1005 };

function post(body: unknown, ip: string) {
  return POST(new Request("http://localhost/api/forecast", {
    method: "POST",
    headers: { "x-forwarded-for": ip },
    body: typeof body === "string" ? body : JSON.stringify(body),
  }));
}

test("予報に使えない髪質、天気、日付、壊れた JSON は 400 を返す", async () => {
  const invalid = [
    "{", null, {}, JSON.stringify({ profile, day }).replace("1005", "1e999"),
    ...[{ curlIndex: -1 }, { curlIndex: 9 }, { curlIndex: 1.5 }, { frizzLevel: 4 }, { frizzLevel: "0" },
      { thickness: "不明" }, { length: null }, { offset: 101 }].map((p) => ({ profile: { ...profile, ...p }, day })),
    ...[{ humidity: 101 }, { humidity: -1 }, { pressure: 0 }, { pressure: 1101 },
      { date: "2026-02-29" }, { date: "2026-1-1" }].map((d) => ({ profile, day: { ...day, ...d } })),
  ];
  for (const data of invalid) assert.equal((await post(data, "192.0.2.1")).status, 400);
});

test("モデルに気圧を渡しても、髪の数値には湿度と髪質の計算を使う", async (t) => {
  const old = process.env.HAIR_MODEL_URL;
  process.env.HAIR_MODEL_URL = "http://localhost";
  t.after(() => {
    if (old === undefined) delete process.env.HAIR_MODEL_URL;
    else process.env.HAIR_MODEL_URL = old;
  });
  const pressures: number[] = [];
  t.mock.method(globalThis, "fetch", async (_url: string, init: RequestInit) => {
    const prompt = JSON.parse(String(init.body)).messages[0].content;
    pressures.push(JSON.parse(prompt.split("\n\n").at(-1)).weather.pressure_hpa);
    const content = JSON.stringify({ hair_hpa: 990, advice: "毛先を保湿しましょう。" });
    return Response.json({ choices: [{ message: { content } }] });
  });
  for (const pressure of [968, 1030]) {
    const res = await post({ profile, day: { ...day, pressure } }, "192.0.2.2");
    assert.equal(res.status, 200);
    const { day: result } = await res.json();
    assert.equal(result.advice, "毛先を保湿しましょう。");
    assert.equal(result.hairHpa, 1009);
    assert.equal(result.score.total, pressure + 1009);
  }
  assert.deepEqual(pressures, [968, 1030]);
});

test("同じ IP の 21 回目は 429 を返し、別の IP と 10 分後は受け付ける", async (t) => {
  const start = Date.now();
  const clock = t.mock.method(Date, "now", () => start);
  const ip = "192.0.2.3";
  for (let i = 0; i < 20; i++) assert.equal((await post({}, ip)).status, 400);
  const limited = await post({}, ip);
  assert.equal(limited.status, 429);
  assert.equal(limited.headers.get("retry-after"), "600");
  assert.equal((await post({}, "192.0.2.4")).status, 400);
  clock.mock.mockImplementation(() => start + 600_000);
  assert.equal((await post({}, ip)).status, 400);
});
