// 髪の警報・注意報。気象庁の警報の段階（注意報・警報・特別警報）になぞらえて、髪の hPa から決める。

import type { Weather } from "./hpa";

export type AlertLevel = "none" | "advisory" | "warning" | "emergency";

export type HairAlert = {
  level: AlertLevel;
  /** 例：「うねり注意報」。発表なしのときは空文字 */
  title: string;
  /** 空の気圧が低い日は「髪台風」として番号をつける */
  typhoon: boolean;
};

/** 髪の hPa の境目。これより下で発表する */
export const ALERT_THRESHOLDS = { advisory: 1005, warning: 990, emergency: 975 } as const;
/** 空の気圧がこれより低い日は髪台風 */
export const TYPHOON_HPA = 1000;
/** 湿度がこれ以下で、ほかに発表がなければ静電気注意報 */
export const DRY_HUMIDITY = 40;

export function hairAlert(hair: number, weather: Weather): HairAlert {
  const typhoon = weather.pressure < TYPHOON_HPA && hair < ALERT_THRESHOLDS.advisory;
  if (hair < ALERT_THRESHOLDS.emergency) return { level: "emergency", title: "髪爆発特別警報", typhoon };
  if (hair < ALERT_THRESHOLDS.warning) return { level: "warning", title: "広がり警報", typhoon };
  if (hair < ALERT_THRESHOLDS.advisory) return { level: "advisory", title: "うねり注意報", typhoon };
  if (weather.humidity <= DRY_HUMIDITY) return { level: "advisory", title: "静電気注意報", typhoon: false };
  return { level: "none", title: "", typhoon: false };
}
