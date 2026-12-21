/** +5 / −5 / ±0 の形で符号つきにする（マイナスは全角の − を使う） */
export const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${Math.abs(n)}` : "±0");

/** YYYY-MM-DD → 12/19(土) */
export function formatDate(date: string) {
  const d = new Date(`${date}T00:00:00+09:00`);
  return new Intl.DateTimeFormat("ja-JP", { month: "numeric", day: "numeric", weekday: "short", timeZone: "Asia/Tokyo" }).format(d);
}
