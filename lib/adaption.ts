// Adaption の推論 API（OpenAI 互換の Chat Completions）を呼ぶ。サーバー側だけで使う。
// https://docs.adaptionlabs.ai/api/resources/chat/subresources/completions/methods/create

import type { HairProfile, Weather } from "./hpa.ts";
import { FRIZZ_JA, HAIR_TYPES } from "./hpa.ts";

const ENDPOINT = "https://api.prod.adaptionlabs.ai/api/v1/chat/completions";

export type ModelInput = {
  hair: { type: string; thickness: string; length: string; frizz_base: number };
  weather: { pressure_hpa: number; humidity: number };
  reference_hair_hpa: number;
};

export type ModelOutput = { hair_hpa: number; advice: string };

/** 学習データと推論で同じ文面を使う（scripts/adaption もこれと揃える） */
export const SYSTEM_PROMPT = [
  "あなたは髪のコンディション予報士です。",
  "髪質と天気から、その日の髪の状態を hPa（1013 が普通、上ほどまとまる、下ほどうねる・広がる）で表し、日本語で具体的な対策を1〜3文で出します。",
  "髪質と湿度をもとに、です・ます調で目安を伝えます。気圧は髪の予報や対策に使わず、hair_hpa は reference_hair_hpa と同じ整数にします。",
  '出力は JSON だけ: {"hair_hpa": 整数, "advice": "文字列"}',
].join("\n");

export function toModelInput(profile: HairProfile, weather: Weather, reference: number, frizzBase: number): ModelInput {
  const type = HAIR_TYPES[profile.curlIndex]?.ja ?? "不明";
  return {
    hair: {
      type: `${type}（${FRIZZ_JA[profile.frizzLevel] ?? ""}）`,
      thickness: profile.thickness,
      length: profile.length,
      frizz_base: Math.round(frizzBase * 100) / 100,
    },
    weather: { pressure_hpa: weather.pressure, humidity: weather.humidity },
    reference_hair_hpa: reference,
  };
}

/** AutoScientist で学習したモデルを動かしているローカルサーバー（OpenAI 互換。scripts/local-model/serve.sh） */
function trainedUrl(): string | null {
  return process.env.HAIR_MODEL_URL?.replace(/\/$/, "") || null;
}

export function trainedModelName(): string {
  return process.env.HAIR_MODEL_LABEL || "学習済み Qwen3.5-9B";
}

export function isConfigured(): boolean {
  return Boolean(process.env.ADAPTION_API_KEY || trainedUrl());
}

export function modelName(): string {
  return process.env.ADAPTION_MODEL || "glm-5.2";
}

/** 画面に出す、いま優先して使うモデルの名前 */
export function activeModelName(): string | null {
  if (trainedUrl()) return trainedModelName();
  return process.env.ADAPTION_API_KEY ? modelName() : null;
}

function parseOutput(text: string): ModelOutput | null {
  const match = text.match(/\{[\s\S]*\}/);
  if (!match) return null;
  try {
    const obj = JSON.parse(match[0]) as Partial<ModelOutput>;
    const hpa = Number(obj.hair_hpa);
    if (!Number.isFinite(hpa) || typeof obj.advice !== "string" || !obj.advice.trim()) return null;
    return { hair_hpa: Math.round(hpa), advice: obj.advice.trim() };
  } catch {
    return null;
  }
}

export type ModelResult = ModelOutput & { model: string };

/** モデルに予報させる。学習済みモデル → Adaption のホストモデルの順に試し、どちらもだめなら null（呼び出し側で計算式に切り替える） */
export async function forecastWithAdaption(input: ModelInput): Promise<ModelResult | null> {
  const trained = await forecastWithTrained(input);
  if (trained) return { ...trained, model: trainedModelName() };
  const hosted = await forecastWithHosted(input);
  return hosted && { ...hosted, model: modelName() };
}

/** 学習済みモデル。学習データと同じく、指示文と入力をひとつの user メッセージにして、考える段階なしで答えさせる */
async function forecastWithTrained(input: ModelInput, timeoutMs = 20_000): Promise<ModelOutput | null> {
  const base = trainedUrl();
  if (!base) return null;
  return callChat(
    `${base}/chat/completions`,
    {},
    {
      model: "default_model",
      temperature: 0.3,
      max_tokens: 400,
      chat_template_kwargs: { enable_thinking: false },
      messages: [{ role: "user", content: `${SYSTEM_PROMPT}\n\n${JSON.stringify(input)}` }],
    },
    timeoutMs,
    "学習済みモデル",
  );
}

async function forecastWithHosted(input: ModelInput, timeoutMs = 30_000): Promise<ModelOutput | null> {
  const key = process.env.ADAPTION_API_KEY;
  if (!key) return null;
  return callChat(
    ENDPOINT,
    { Authorization: `Bearer ${key}` },
    {
      model: modelName(),
      temperature: 0.3,
      // glm-5.2 などは答える前に考える（reasoning）。考えすぎると content が空のまま上限に届くので、短く考えさせて枠も広げる
      reasoning_effort: "low",
      max_tokens: 1500,
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: JSON.stringify(input) },
      ],
    },
    timeoutMs,
    "Adaption",
  );
}

async function callChat(
  url: string,
  headers: Record<string, string>,
  body: object,
  timeoutMs: number,
  label: string,
): Promise<ModelOutput | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: "POST",
      signal: controller.signal,
      headers: { ...headers, "Content-Type": "application/json" },
      body: JSON.stringify(body),
      cache: "no-store",
    });
    if (!res.ok) {
      // 403 などは中身が空のことがあるので、どこが断ったか分かるよう応答ヘッダーの一部も出す
      const via = ["server", "cf-ray", "x-request-id", "www-authenticate"].map((h) => `${h}=${res.headers.get(h) ?? "-"}`).join(" ");
      console.error(label, res.status, via, (await res.text().catch(() => "")).slice(0, 300));
      return null;
    }
    const json = (await res.json()) as { choices?: { message?: { content?: string } }[] };
    const out = parseOutput(json.choices?.[0]?.message?.content ?? "");
    if (!out) {
      console.error(`${label}: JSON を読めない応答`, JSON.stringify(json).slice(0, 300));
      return null;
    }
    return out;
  } catch (e) {
    console.error(label, e instanceof Error ? e.message : e);
    return null;
  } finally {
    clearTimeout(timer);
  }
}
