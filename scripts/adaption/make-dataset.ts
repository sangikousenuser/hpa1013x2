// 髪質 × 気圧 × 湿度 の組み合わせを網羅した学習データを作る。
// アプリと同じ計算式（lib/hpa.ts）と同じ入力形式（lib/adaption.ts）を使うので、学習と推論がずれない。
//
//   node --experimental-strip-types scripts/adaption/make-dataset.ts [行数]
//
// 出力: scripts/adaption/out/hair-hpa-grid.csv（prompt, completion の 2 列）

import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { SYSTEM_PROMPT, toModelInput } from "../../lib/adaption.ts";
import { computeHairHpa, HAIR_TYPES, ruleAdvice, type HairProfile, type Length, type Thickness } from "../../lib/hpa.ts";

const rows = Number(process.argv[2] ?? 1500);
const THICKNESS: Thickness[] = ["細い", "普通", "太い"];
const LENGTHS: Length[] = ["ショート", "ミディアム", "セミロング", "ロング"];

// 再現できるように乱数の種を固定する
let seed = 2026;
const rand = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
const pick = <T,>(a: readonly T[]) => a[Math.floor(rand() * a.length)];

// 天気は「よくある日」と「極端な日（台風・梅雨・冬の乾燥）」を混ぜる
function sampleWeather() {
  const r = rand();
  if (r < 0.15) return { pressure: 960 + Math.round(rand() * 25), humidity: 85 + Math.round(rand() * 13) }; // 台風
  if (r < 0.35) return { pressure: 998 + Math.round(rand() * 10), humidity: 78 + Math.round(rand() * 17) }; // 梅雨
  if (r < 0.5) return { pressure: 1018 + Math.round(rand() * 14), humidity: 20 + Math.round(rand() * 20) }; // 冬晴れ
  return { pressure: 995 + Math.round(rand() * 30), humidity: 35 + Math.round(rand() * 55) };
}

const csvCell = (s: string) => `"${s.replace(/"/g, '""')}"`;
const lines = ["prompt,completion"];

for (let i = 0; i < rows; i++) {
  const profile: HairProfile = {
    curlIndex: Math.floor(rand() * HAIR_TYPES.length),
    typeLabel: "",
    frizzLevel: Math.floor(rand() * 4),
    thickness: pick(THICKNESS),
    length: pick(LENGTHS),
    offset: 0,
    source: "manual",
    createdAt: "",
  };
  const weather = sampleWeather();
  const b = computeHairHpa(profile, weather);
  const input = toModelInput(profile, weather, b.hairHpa, b.frizzBase);
  const prompt = `${SYSTEM_PROMPT}\n\n${JSON.stringify(input)}`;
  const completion = JSON.stringify({ hair_hpa: b.hairHpa, advice: ruleAdvice(profile, weather, b) });
  lines.push(`${csvCell(prompt)},${csvCell(completion)}`);
}

const out = join(dirname(fileURLToPath(import.meta.url)), "out", "hair-hpa-grid.csv");
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, lines.join("\n") + "\n");
console.log(`${rows} 行を書き出しました: ${out}`);
