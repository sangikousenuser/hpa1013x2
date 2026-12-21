// YouCam API（Perfect Corp）の髪分析クライアント。サーバー側だけで使う。
// 仕様: https://docs.perfectcorp.com/reference/ai_hair_frizziness_detection
//       https://docs.perfectcorp.com/reference/ai_hair_type_detection
//       https://docs.perfectcorp.com/reference/ai_hair_length_detection
//       https://docs.perfectcorp.com/reference/description/ai_hair_density_detection

import { HAIR_TYPES, lengthFromTerm, thicknessFromDensity, type Length, type Thickness } from "./hpa.ts";

const BASE = "https://yce-api-01.makeupar.com";

export type HairAnalysis = {
  hairType: { mapping: string; term: string; curlIndex: number };
  frizz: { mapping: number; term: string };
  /** 正面の写真から。判定できなかったら null（手で選んでもらう） */
  length: { term: string; value: Length } | null;
  /** 正面の写真（生え際）から。判定できなかったら null */
  density: { level: number; term: string; thickness: Thickness } | null;
};

export type TaskKey = "type" | "frizz" | "length" | "density";
export type Progress =
  | { kind: "upload"; done: number; total: number }
  | { kind: "task"; task: TaskKey; state: "running" | "done" | "failed" };

export class YouCamError extends Error {
  constructor(message: string, readonly code?: string) {
    super(message);
  }
}

type UploadSlot = {
  file_id: string;
  requests: { url: string; method: string; headers: Record<string, string> }[];
};

function apiKey(): string {
  const key = process.env.YOUCAM_API_KEY;
  if (!key) throw new YouCamError("YOUCAM_API_KEY が設定されていません", "NoApiKey");
  return key;
}

async function call<T>(path: string, init: RequestInit = {}, retries = 1): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      const res = await fetch(`${BASE}${path}`, {
        ...init,
        signal: AbortSignal.timeout(25_000),
        headers: { Authorization: `Bearer ${apiKey()}`, "Content-Type": "application/json", ...init.headers },
        cache: "no-store",
      });
      const json = (await res.json().catch(() => ({}))) as { status?: number; data?: T; error_code?: string; error?: string };
      if (!res.ok) {
        if (res.status >= 500 && attempt < retries) {
          await new Promise((r) => setTimeout(r, 600));
          continue;
        }
        throw new YouCamError(`YouCam ${path} が ${res.status} を返しました`, json.error_code ?? json.error);
      }
      return json.data as T;
    } catch (e) {
      if (e instanceof YouCamError || attempt >= retries) throw e;
      await new Promise((r) => setTimeout(r, 600));
    }
  }
}

/** 複数画像を 1 回のファイル登録でまとめてアップロードし、file_id の配列を返す */
async function uploadImages(files: File[], onEach: () => void): Promise<string[]> {
  const payload = files.map((file, i) => ({
    content_type: file.type === "image/png" ? "image/png" : "image/jpg",
    file_name: file.name || `hair-${i}.jpg`,
    file_size: file.size,
  }));
  const data = await call<{ files: UploadSlot[] }>("/s2s/v2.0/file", {
    method: "POST",
    body: JSON.stringify({ files: payload }),
  });
  const slots = data?.files;
  if (!Array.isArray(slots) || slots.length !== files.length) {
    throw new YouCamError("アップロード先の取得に失敗しました", "error_upload");
  }
  return Promise.all(
    files.map(async (file, i) => {
      const slot = slots[i];
      const req = slot.requests[0];
      const put = await fetch(req.url, {
        method: req.method || "PUT",
        signal: AbortSignal.timeout(30_000),
        headers: req.headers,
        body: Buffer.from(await file.arrayBuffer()),
      });
      if (!put.ok) throw new YouCamError(`画像のアップロードに失敗しました（${put.status}）`, "error_upload");
      onEach();
      return slot.file_id;
    }),
  );
}

type TaskStatus<R> = { task_status: "running" | "success" | "error"; error?: string | null; error_message?: string; results?: R };

async function runTask<R>(feature: string, body: Record<string, unknown>, timeoutMs = 90_000): Promise<R> {
  const { task_id } = await call<{ task_id: string }>(`/s2s/v2.0/task/${feature}`, {
    method: "POST",
    body: JSON.stringify(body),
  });
  const started = Date.now();
  let poll = 0;
  while (Date.now() - started < timeoutMs) {
    // 初回は短めに確認し、完了までの待ちを詰める
    const wait = poll === 0 ? 800 : poll < 4 ? 1000 : 1300;
    poll++;
    await new Promise((r) => setTimeout(r, wait));
    const status = await call<TaskStatus<R>>(`/s2s/v2.0/task/${feature}/${task_id}`);
    if (status.task_status === "success" && status.results) return status.results;
    if (status.task_status === "error") {
      throw new YouCamError(status.error_message || "分析に失敗しました", status.error ?? undefined);
    }
  }
  throw new YouCamError("分析がタイムアウトしました", "TaskTimeout");
}

type Labeled = { mapping?: number | string; term?: string };

/** 結果の形が仕様書で確かめきれないので、mapping か term を持つ最初の値を探す */
function firstLabeled(results: unknown): Labeled | null {
  if (!results || typeof results !== "object") return null;
  for (const v of Object.values(results as Record<string, unknown>)) {
    if (v && typeof v === "object" && ("term" in v || "mapping" in v)) return v as Labeled;
  }
  return null;
}

/** wide は長さの判定用の、肩より下まで入る広めの正面写真（なければ front を使う） */
export type Photos = { front: File; right: File; left: File; wide?: File };

// YouCam の資料は「右」「左」が本人から見た向きか画面の向きかを書いていない。
// 角度エラーになったら左右を入れ替えて一度だけ試し、通った順番を分析の種類ごとに覚えておく
// （くせは入れ替えると通り、広がりは元の順で通った例がある）
const swapSides = new Map<string, boolean>();

async function threeView<R>(feature: string, front: string, right: string, left: string): Promise<R> {
  const order = (swap: boolean) => (swap ? [front, left, right] : [front, right, left]);
  const first = swapSides.get(feature) ?? false;
  try {
    return await runTask<R>(feature, { src_file_ids: order(first) });
  } catch (e) {
    if (!(e instanceof YouCamError) || (e.code !== "error_face_angle_invalid" && e.code !== "error_pose")) throw e;
    const r = await runTask<R>(feature, { src_file_ids: order(!first) });
    swapSides.set(feature, !first);
    console.info(`YouCam ${feature}: 左右を${first ? "元に戻す" : "入れ替える"}と通りました`);
    return r;
  }
}

const DENSITY_LEVEL: Record<string, number> = { "extremely low density": 1, "low density": 2, "medium density": 3, "high density": 4 };

/**
 * 写真から髪を分析する。
 * - くせ（hair-type）と広がり（frizziness）：正面・右・左の 3 枚
 * - 長さ（hair-length）：広めの正面の 1 枚（なければ正面）
 * - 量（hair-density）：正面の 1 枚（顔と生え際が写っていればよい）
 * 4 つのタスクは並列に走らせ、進み具合を onProgress で知らせる。長さと量は失敗しても全体は止めない。
 */
export async function analyzeHair(photos: Photos, onProgress: (p: Progress) => void = () => {}): Promise<HairAnalysis> {
  const list = [photos.front, photos.right, photos.left, ...(photos.wide ? [photos.wide] : [])];
  const total = list.length;
  let uploaded = 0;
  onProgress({ kind: "upload", done: 0, total });
  const ids = await uploadImages(list, () => onProgress({ kind: "upload", done: ++uploaded, total }));
  const [front, right, left, wide] = ids;
  if (!front || !right || !left) throw new Error("写真が足りません");

  const tracked = async <R,>(task: TaskKey, run: () => Promise<R>): Promise<R> => {
    onProgress({ kind: "task", task, state: "running" });
    try {
      const r = await run();
      onProgress({ kind: "task", task, state: "done" });
      return r;
    } catch (e) {
      onProgress({ kind: "task", task, state: "failed" });
      throw e;
    }
  };
  const optional = <R,>(name: string, p: Promise<R>) => p.catch((e) => (console.error(`YouCam ${name}（任意）`, e instanceof YouCamError ? `${e.code} ${e.message}` : e), null));

  const detectLength = async () => {
    if (!wide) return runTask<unknown>("hair-length-detection", { src_file_id: front });
    try {
      return await runTask<unknown>("hair-length-detection", { src_file_id: wide });
    } catch {
      // 広めの写真で顔が小さすぎた場合などは正面写真で再試行する
      return runTask<unknown>("hair-length-detection", { src_file_id: front });
    }
  };

  const [typeRes, frizzRes, lengthRes, densityRes] = await Promise.all([
    tracked("type", () => threeView<{ hair_type: { mapping: string; term: string } }>("hair-type-detection", front, right, left)),
    tracked("frizz", () => threeView<{ hair_frizziness: { mapping: number; term: string } }>("hair-frizziness-detection", front, right, left)),
    optional("length", tracked("length", detectLength)),
    optional("density", tracked("density", () => runTask<unknown>("hair-density-detection", { src_file_id: front }))),
  ]);

  const rawMap = (typeRes.hair_type.mapping ?? "").trim().toLowerCase();
  const rawTerm = (typeRes.hair_type.term ?? "").trim().toLowerCase();
  const curlIndex = Math.max(
    0,
    HAIR_TYPES.findIndex((t) => t.mapping.toLowerCase() === rawMap || t.term.toLowerCase() === rawTerm),
  );

  const lengthLabel = firstLabeled(lengthRes);
  const lengthValue = lengthLabel?.term ? lengthFromTerm(lengthLabel.term) : null;

  const densityLabel = firstLabeled(densityRes);
  // term（Extremely Low〜High Density）から 1〜4 に。なければ mapping（0〜3 の小数）から
  const mapping = Number(densityLabel?.mapping);
  const level = DENSITY_LEVEL[densityLabel?.term?.toLowerCase() ?? ""] ?? (Number.isFinite(mapping) && densityLabel?.mapping != null ? Math.min(4, Math.round(mapping) + 1) : 0);

  return {
    hairType: { ...typeRes.hair_type, curlIndex },
    frizz: { mapping: Number(frizzRes.hair_frizziness.mapping), term: frizzRes.hair_frizziness.term },
    length: lengthValue && lengthLabel?.term ? { term: lengthLabel.term, value: lengthValue } : null,
    density: level >= 1 && level <= 4 ? { level, term: densityLabel?.term ?? "", thickness: thicknessFromDensity(level) } : null,
  };
}

/** 「今夜の髪」用：広がりだけを判定する（正面・右・左の 3 枚） */
export async function analyzeFrizz(photos: Photos, onProgress: (p: Progress) => void = () => {}): Promise<HairAnalysis["frizz"]> {
  const files = [photos.front, photos.right, photos.left];
  let uploaded = 0;
  onProgress({ kind: "upload", done: 0, total: 3 });
  const ids = await uploadImages(files, () => onProgress({ kind: "upload", done: ++uploaded, total: 3 }));
  onProgress({ kind: "task", task: "frizz", state: "running" });
  try {
    const r = await threeView<{ hair_frizziness: { mapping: number; term: string } }>("hair-frizziness-detection", ids[0], ids[1], ids[2]);
    onProgress({ kind: "task", task: "frizz", state: "done" });
    return { mapping: Number(r.hair_frizziness.mapping), term: r.hair_frizziness.term };
  } catch (e) {
    onProgress({ kind: "task", task: "frizz", state: "failed" });
    throw e;
  }
}

/** よくあるエラーコードを、撮り直しのヒントに変える */
export function hintFor(code?: string): string | undefined {
  switch (code) {
    case "error_no_face":
    case "error_face_position_invalid":
    case "error_face_position_too_small":
    case "error_face_position_out_of_boundary":
      return "少し離れて、顔と髪全体が写るように撮り直してください。";
    case "error_face_angle_invalid":
    case "error_pose":
      return "顔の向きがわかるように、髪全体が枠に収まる範囲で近づいてください。";
    case "error_insufficient_lighting":
      return "明るい場所で撮り直してください。";
    case "error_mismatch_image_size":
      return "3 枚とも同じサイズの写真にしてください。";
    case "error_below_min_image_size":
      return "写真が小さすぎます。320 ピクセル以上の写真を選んでください。";
    case "CreditInsufficiency":
      return "写真分析の利用上限に達しました。髪の状態を自分で選んでください。";
    default:
      return undefined;
  }
}
