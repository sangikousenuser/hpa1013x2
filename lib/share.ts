// シェアカードに載せる文言。画像を描く処理（components/ShareCard）と、シェアのときの本文の両方で使う。

import type { Score } from "./hpa.ts";
import { TARGET } from "./hpa.ts";

export type ShareInput = {
  /** YYYY-MM-DD */
  date: string;
  /** 「東京」「デモ：台風の日」など */
  place: string;
  score: Score;
  /** 例：「広がり警報」。発表なしは空文字 */
  alertTitle: string;
  /** 「対策をした」がオンなら true */
  cared: boolean;
};

export type ShareContent = {
  achieved: boolean;
  /** 12/20(日) ・ 東京 */
  dateLine: string;
  /** 2026 達成！ ／ あと 72 hPa */
  headline: string;
  /** カードの下の小さい行 */
  note: string;
  /** シェアの本文 */
  text: string;
};

export function shareContent(x: ShareInput, formattedDate: string): ShareContent {
  const { sky, hair, total } = x.score;
  const achieved = total >= TARGET;
  const place = x.place.startsWith("デモ") ? x.place.replace(/^デモ：/, "デモ・") : x.place;
  const headline = achieved ? "2026 達成！" : `あと ${TARGET - total} hPa`;
  const parts = [x.alertTitle, x.cared ? "対策あり" : ""].filter(Boolean);
  const note = parts.length ? parts.join(" ・ ") : achieved ? "空と髪がそろった日" : "";
  return {
    achieved,
    dateLine: `${formattedDate} ・ ${place}`,
    headline,
    note,
    text: `今日の空 ${sky} ＋ 髪 ${hair} ＝ ${total}。${achieved ? "2026 に届いた！" : `2026 まであと ${TARGET - total} hPa。`} #2x1013hPa`,
  };
}
