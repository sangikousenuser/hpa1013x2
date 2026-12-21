// 時間帯で空の色を変える。日の出・日の入りは東京のおおよその時刻を、日付から計算する
// （6 月は 4:25 ごろ / 19:00 ごろ、12 月は 6:45 ごろ / 16:35 ごろ）。

export type Phase = "dawn" | "day" | "dusk" | "night";
export type SkyChoice = "auto" | Phase;

export const PHASE_JA: Record<Phase, string> = { dawn: "朝焼け", day: "昼", dusk: "夕焼け", night: "夜" };

/** 時間帯ごとのブラウザのバーの色（空のいちばん上の色） */
export const THEME_COLOR: Record<Phase, string> = { dawn: "#5a6db0", day: "#2f6fd0", dusk: "#2f3b7e", night: "#070d22" };

const KEY = "hpa.sky";

export function sunTimes(date: Date): { sunrise: number; sunset: number } {
  const start = Date.UTC(date.getFullYear(), 0, 0);
  const day = (Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) - start) / 86_400_000;
  // 夏至（6/21 ごろ）でいちばん昼が長い
  const c = Math.cos((2 * Math.PI * (day - 172)) / 365);
  return { sunrise: 5.55 - 1.15 * c, sunset: 17.8 + 1.2 * c };
}

export function phaseAt(date: Date): Phase {
  const { sunrise, sunset } = sunTimes(date);
  const h = date.getHours() + date.getMinutes() / 60;
  if (h >= sunrise - 0.5 && h < sunrise + 1) return "dawn";
  if (h >= sunrise + 1 && h < sunset - 1) return "day";
  if (h >= sunset - 1 && h < sunset + 0.5) return "dusk";
  return "night";
}

export function loadSkyChoice(): SkyChoice {
  try {
    const v = localStorage.getItem(KEY);
    return v === "dawn" || v === "day" || v === "dusk" || v === "night" ? v : "auto";
  } catch {
    return "auto";
  }
}

export function saveSkyChoice(choice: SkyChoice) {
  try {
    if (choice === "auto") localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, choice);
  } catch {}
  applySky();
}

/** html に data-time（時間帯）と data-theme（夜だけ dark）を付ける */
export function applySky(now = new Date()) {
  const choice = loadSkyChoice();
  const phase = choice === "auto" ? phaseAt(now) : choice;
  const root = document.documentElement;
  root.dataset.time = phase;
  root.dataset.theme = phase === "night" ? "dark" : "light";
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", THEME_COLOR[phase]);
  return phase;
}

/**
 * 画面が描かれる前に実行する小さなスクリプト（layout の head に入れる）。
 * これがないと、読み込みの一瞬だけ昼の空が見えてしまう。applySky と同じ計算をする。
 */
export const SKY_BOOT_SCRIPT = `(function(){try{var c=localStorage.getItem("${KEY}");var d=new Date();var p=c;if(!p){var s=Date.UTC(d.getFullYear(),0,0);var n=(Date.UTC(d.getFullYear(),d.getMonth(),d.getDate())-s)/864e5;var k=Math.cos(2*Math.PI*(n-172)/365);var r=5.55-1.15*k,t=17.8+1.2*k,h=d.getHours()+d.getMinutes()/60;p=h>=r-.5&&h<r+1?"dawn":h>=r+1&&h<t-1?"day":h>=t-1&&h<t+.5?"dusk":"night"}var e=document.documentElement;e.dataset.time=p;e.dataset.theme=p==="night"?"dark":"light";var m=document.querySelector('meta[name="theme-color"]');var tc={dawn:"#5a6db0",day:"#2f6fd0",dusk:"#2f3b7e",night:"#070d22"};if(m&&tc[p])m.setAttribute("content",tc[p])}catch(_){}})();`;
