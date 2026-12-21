// 髪予報キャスターの原稿。テレビの天気予報のような言い回しで、今日の予報を読み上げる文にする。
// モデルをもう一度呼ばず、出ている予報（空と髪の hPa、湿度のピーク、警報、モデルの対策文）から組み立てる。

import { TARGET } from "./hpa.ts";

export type CasterInput = {
  /** 今の時刻（時）。あいさつに使う */
  hour: number;
  place: string;
  sky: number;
  humidity: number;
  maxHumidity: number;
  peakHour: number;
  hair: number;
  alertTitle: string;
  typhoonNo: number | null;
  total: number;
  advice: string;
};

function greeting(hour: number) {
  if (hour < 4 || hour >= 18) return "こんばんは。";
  if (hour < 11) return "おはようございます。";
  return "こんにちは。";
}

/** 1 文ずつに分けた原稿（字幕は 1 文ずつ出す） */
export function casterScript(x: CasterInput): string[] {
  const lines: string[] = [];
  // デモ天気（「デモ：台風の日」）は地名がないので「今日の空」と読む
  const place = x.place.startsWith("デモ") ? "今日" : x.place;
  lines.push(`${greeting(x.hour)}髪予報の時間です。`);
  lines.push(`${place}の空は ${x.sky} hPa、${x.sky < 1013 ? "低気圧に覆われています" : "高気圧に覆われています"}。`);
  if (x.maxHumidity >= 65) lines.push(`日中の平均湿度は ${x.humidity}%、${x.peakHour}時ごろには ${x.maxHumidity}% まで上がる見込みです。`);
  else lines.push(`日中の平均湿度は ${x.humidity}%、${x.humidity <= 40 ? "乾いた空気が流れ込んでいます" : "過ごしやすい一日です"}。`);

  // 髪の各地の様子。湿度のピークが午後なら「午後から下り坂」
  if (x.hair < 990) {
    lines.push(`あなたの髪は ${x.hair} hPa。前髪は${x.peakHour >= 12 ? "午後から下り坂" : "朝のうちから崩れやすく"}、毛先には湿った前線が停滞する見込みです。`);
  } else if (x.hair < 1013) {
    lines.push(`あなたの髪は ${x.hair} hPa。前髪は${x.peakHour >= 12 ? "夕方にかけて" : "午前中"}、ところによりうねりが出るでしょう。`);
  } else {
    lines.push(`あなたの髪は ${x.hair} hPa。頭のてっぺんから毛先まで、おおむね晴れるでしょう。`);
  }
  if (x.typhoonNo !== null) lines.push(`なお、髪台風 ${x.typhoonNo} 号が接近しています。`);
  if (x.alertTitle) lines.push(`現在、${x.alertTitle}が出ています。`);

  lines.push(x.total >= TARGET ? `空と髪の合計は ${x.total} hPa。2026 に届く、すばらしい一日です。` : `空と髪の合計は ${x.total} hPa。2026 まで、あと ${TARGET - x.total} hPa です。`);
  const advice = splitSentences(x.advice);
  if (advice.length) lines.push(`対策です。${advice[0]}`, ...advice.slice(1));
  lines.push("以上、髪予報でした。");
  return lines;
}

/** 字幕は hPa のまま、読み上げでは「ヘクトパスカル」と読ませる */
export const spoken = (line: string) => line.replace(/hPa/g, "ヘクトパスカル");

/** 「。」で区切る。区切りの記号は文に残す */
export function splitSentences(text: string): string[] {
  return text.match(/[^。！？]+[。！？]?/g)?.map((s) => s.trim()).filter(Boolean) ?? [];
}
