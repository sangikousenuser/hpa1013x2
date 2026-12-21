// 髪の hPa を求める計算式。
// 湿度による髪の広がりを、空の気圧と足せるように hPa で表す。

export const STANDARD_HPA = 1013;
export const TARGET = 2026; // = 2 × 1013

export type Thickness = "細い" | "普通" | "太い";
export type Length = "ショート" | "ミディアム" | "セミロング" | "ロング";

export type HairProfile = {
  /** YouCam の hair_type.mapping を 0〜8 に並べた番号（0 = ほぼ直毛, 8 = 強いコイル） */
  curlIndex: number;
  /** YouCam の hair_type.term（表示用） */
  typeLabel: string;
  /** YouCam の hair_frizziness.mapping（0〜3） */
  frizzLevel: number;
  thickness: Thickness;
  length: Length;
  /** 「今夜の髪」で学んだ予報の調整値（hPa） */
  offset: number;
  source: "youcam" | "demo" | "manual";
  createdAt: string;
};

export type Weather = {
  pressure: number; // hPa（海面気圧）
  humidity: number; // %
};

export const HAIR_TYPES = [
  { mapping: "1 to 2a", term: "Straight to Slight Wavy", ja: "ほぼ直毛" },
  { mapping: "2a to 2b", term: "Slight to Medium Wavy", ja: "ゆるいウェーブ" },
  { mapping: "2b to 2c", term: "Medium to Thick Wavy", ja: "しっかりウェーブ" },
  { mapping: "2c to 3a", term: "Thick Wavy to Loose Curls", ja: "強いウェーブ" },
  { mapping: "3a to 3b", term: "Loose to Medium Curls", ja: "ゆるいカール" },
  { mapping: "3b to 3c", term: "Medium to Tight Curls", ja: "しっかりカール" },
  { mapping: "3c to 4a", term: "Tight Curls to Kinky Soft", ja: "細かいカール" },
  { mapping: "4a to 4b", term: "Kinky Soft to Coily", ja: "コイル" },
  { mapping: "4b to 4c", term: "Coily to Extremely Coily", ja: "強いコイル" },
] as const;

export const FRIZZ_JA = ["広がらない", "少し広がる", "広がる", "強く広がる"] as const;

/** YouCam の髪の長さ判定（hair_length.term）を、アプリの 4 段階にそろえる */
export function lengthFromTerm(term: string): Length | null {
  switch (term.trim().toLowerCase()) {
    case "above the ears":
    case "ear length":
    case "ear length or longer":
    case "short hair":
      return "ショート";
    case "short hair or longer":
    case "above chest":
      return "ミディアム";
    case "above chest or longer":
      return "セミロング";
    case "long hair":
      return "ロング";
    default:
      return null;
  }
}

/**
 * YouCam は髪 1 本の太さを測れないので、髪の密度（頭皮の見え方、レベル 1〜4）から髪の量として推し量る。
 * 密度が低いほど、湿気で形が崩れやすい細い髪として扱う。
 */
export function thicknessFromDensity(level: number): Thickness {
  if (level <= 2) return "細い";
  if (level === 3) return "普通";
  return "太い";
}

const THICKNESS_FACTOR: Record<Thickness, number> = { 細い: 1.15, 普通: 1.0, 太い: 0.9 };
const LENGTH_FACTOR: Record<Length, number> = { ショート: 0.85, ミディアム: 1.0, セミロング: 1.05, ロング: 1.15 };

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

/** 0〜1。髪そのもののうねりやすさ（くせの強さと普段の広がり） */
export function frizzBase(p: Pick<HairProfile, "curlIndex" | "frizzLevel">): number {
  return clamp(0.5 * (p.curlIndex / 8) + 0.5 * (p.frizzLevel / 3), 0, 1);
}

/** 湿気への反応のしやすさ。係数はアプリ独自の目安 */
export function sensitivity(p: Pick<HairProfile, "curlIndex" | "frizzLevel" | "thickness" | "length">): number {
  return (0.4 + 0.6 * frizzBase(p)) * THICKNESS_FACTOR[p.thickness] * LENGTH_FACTOR[p.length];
}

/** 湿度の影響。50% 以下は 0、90% 以上は 1 */
export function humidityLoad(humidity: number): number {
  return clamp((humidity - 50) / 40, 0, 1);
}

export type Breakdown = {
  frizzBase: number;
  sensitivity: number;
  humidityLoad: number;
  swelling: number;
  offset: number;
  hairHpa: number;
};

/**
 * 髪の hPa = 1013 + 10 × (1 − うねりやすさ) − 5 − 45 × 膨らみ + 予報の調整値
 * 膨らみ = 湿気への反応 × 湿度の影響
 */
export function computeHairHpa(profile: HairProfile, weather: Weather): Breakdown {
  const fb = frizzBase(profile);
  const sens = sensitivity(profile);
  const h = humidityLoad(weather.humidity);
  const swelling = sens * h;
  const hairHpa = Math.round(STANDARD_HPA + 10 * (1 - fb) - 5 - 45 * swelling + profile.offset);
  return { frizzBase: fb, sensitivity: sens, humidityLoad: h, swelling, offset: profile.offset, hairHpa };
}

/**
 * 対策をしたときに戻せる hPa の目安。
 * 湿気で膨らむ分（45 × 膨らみ）のうち、オイルや乾かし方で半分ほど抑えられるとみる。
 * 膨らみがほとんどない日は 0（対策の欄を出さない）
 */
export function careBoost(b: Pick<Breakdown, "swelling">): number {
  return Math.round(45 * b.swelling * 0.5);
}

/** 実際の髪の状態（広がり 0〜3）を hPa に直す。「今夜の髪」用 */
export function observedHairHpa(profile: HairProfile, frizzLevel: number): number {
  return Math.round(STANDARD_HPA + 10 * (1 - frizzBase(profile)) - 5 - 15 * clamp(frizzLevel, 0, 3));
}

export type Score = {
  sky: number;
  hair: number;
  total: number;
  gap: number; // 2026 までの差（マイナスなら不足）
  score: number; // 0〜100
};

export function scoreOf(sky: number, hair: number): Score {
  const total = Math.round(sky) + Math.round(hair);
  const gap = total - TARGET;
  // 2026 以上なら満点。届かない分 1 hPa につき 1 点引く
  const score = gap >= 0 ? 100 : Math.max(0, 100 + gap);
  return { sky: Math.round(sky), hair: Math.round(hair), total, gap, score };
}

/** 「今夜の髪」の誤差から予報の調整値を更新する（指数移動平均） */
export function updateOffset(current: number, forecast: number, observed: number, alpha = 0.3): number {
  const error = observed - forecast;
  return Math.round((current + alpha * error) * 10) / 10;
}

/** API キーがないとき・モデルが返さなかったときの手元のアドバイス */
export function ruleAdvice(profile: HairProfile, weather: Weather, b: Breakdown): string {
  const deficit = b.hairHpa - STANDARD_HPA;
  const parts: string[] = [];
  const longHair = profile.length === "セミロング" || profile.length === "ロング";

  if (weather.humidity >= 75) {
    parts.push(`湿度 ${weather.humidity}% で、髪が水分を吸って広がりやすい日です。`);
  } else if (weather.humidity <= 40) {
    parts.push(`湿度 ${weather.humidity}% と乾燥ぎみです。静電気で毛先が浮きやすい日です。`);
  } else {
    parts.push(`湿度 ${weather.humidity}% で、髪は比較的落ち着きやすい日です。`);
  }

  if (deficit <= -25) {
    parts.push("ヘアオイルを毛先になじませましょう。");
    parts.push(longHair ? "低めのひとつ結びかお団子にするのがおすすめです。" : "根元から毛先に向けてドライヤーを当て、髪の表面を乾かしましょう。");
  } else if (deficit <= -10) {
    parts.push("オイルかバームを少しなじませて、ドライヤーの最後に冷風で仕上げると持ちがよくなります。");
  } else if (weather.humidity <= 40) {
    parts.push("ミストで保湿してからブラッシングしましょう。");
  } else {
    parts.push("いつもどおりのスタイリングで大丈夫です。");
  }

  return parts.join("");
}
