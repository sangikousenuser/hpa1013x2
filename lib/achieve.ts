// 2026 達成の記録。日付は YYYY-MM-DD（日本時間）。

export type AchieveKind = "care" | "forecast" | "actual";
export type AchieveLog = Record<string, AchieveKind>;

function shift(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** 今日（まだなら昨日）から過去へ、途切れずに達成した日数 */
export function streak(log: AchieveLog, today: string): number {
  let day = log[today] ? today : shift(today, -1);
  let n = 0;
  while (log[day]) {
    n++;
    day = shift(day, -1);
  }
  return n;
}

const priority: Record<AchieveKind, number> = { care: 1, forecast: 2, actual: 3 };

export function mark(log: AchieveLog, date: string, kind: AchieveKind): AchieveLog {
  if (log[date] && priority[log[date]] >= priority[kind]) return log;
  return { ...log, [date]: kind };
}

/** その月のカレンダー。日曜始まりで、月の前の空きは null */
export function monthGrid(year: number, month: number): (string | null)[] {
  const first = new Date(Date.UTC(year, month - 1, 1));
  const days = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const cells: (string | null)[] = Array(first.getUTCDay()).fill(null);
  for (let d = 1; d <= days; d++) cells.push(`${year}-${String(month).padStart(2, "0")}-${String(d).padStart(2, "0")}`);
  return cells;
}
