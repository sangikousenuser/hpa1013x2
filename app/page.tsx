"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { AchieveSheet } from "@/components/AchieveSheet";
import { AlertBand } from "@/components/AlertBand";
import { BoardJoinSheet } from "@/components/BoardJoin";
import { CasterButton } from "@/components/Caster";
import { HeadSky } from "@/components/HeadSky";
import { ShareButton } from "@/components/ShareCard";
import { Isobars } from "@/components/Isobars";
import { Celebration } from "@/components/Celebration";
import { Camera, CloudBolt, Location, SunMoon } from "@/components/Icons";
import { NavHead } from "@/components/NavHead";
import { Sheet } from "@/components/Sheet";
import { Meter } from "@/components/Meter";
import { useCountUp } from "@/components/useCountUp";
import { WakeLine } from "@/components/WakeCard";
import type { AchieveLog } from "@/lib/achieve";
import { hairAlert } from "@/lib/alert";
import { syncBoard } from "@/lib/boardClient";
import { casterScript } from "@/lib/caster";
import { shareContent } from "@/lib/share";
import { formatDate, signed } from "@/lib/format";
import { formulaDay, forecastKey, type DayForecast } from "@/lib/forecast";
import { careBoost, FRIZZ_JA, HAIR_TYPES, scoreOf, STANDARD_HPA, TARGET, type HairProfile } from "@/lib/hpa";
import {
  loadAchieved,
  loadBoardMe,
  loadCachedForecast,
  loadCareDate,
  loadProfile,
  loadScenario,
  markAchieved,
  saveCachedForecast,
  saveCareDate,
  saveLastForecast,
  saveScenario,
  typhoonNumber,
  type BoardDraft,
} from "@/lib/store";
import { loadSkyChoice, PHASE_JA, saveSkyChoice, type Phase, type SkyChoice } from "@/lib/timeOfDay";
import { DEMO_SCENARIOS, type DayWeather, type WeatherReport } from "@/lib/weather";

type Coords = { lat: number; lon: number } | null;

function shownForecast(day: DayForecast, careDate: string) {
  const boost = careBoost(day.breakdown);
  const cared = careDate === day.date && boost > 0;
  const shown = cared ? scoreOf(day.weather.pressure, day.hairHpa + boost) : day.score;
  return { boost, cared, shown, alert: hairAlert(shown.hair, day.weather) };
}

export default function Home() {
  const [profile, setProfile] = useState<HairProfile | null | undefined>(undefined);
  const [scenario, setScenario] = useState("");
  const [coords, setCoords] = useState<Coords>(null);
  const [report, setReport] = useState<WeatherReport | null>(null);
  const [days, setDays] = useState<DayForecast[] | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [sky, setSky] = useState<SkyChoice>("auto");
  const [typhoonNo, setTyphoonNo] = useState<number | null>(null);
  const [achieved, setAchieved] = useState<AchieveLog>({});
  const [celebrate, setCelebrate] = useState(false);
  const endCelebrate = useCallback(() => setCelebrate(false), []);
  /** 今日の対策文をモデルが作っているあいだ true（数値は計算式で先に出している） */
  const [pending, setPending] = useState(false);
  const [careDate, setCareDate] = useState("");
  const [headSky, setHeadSky] = useState(false);
  const [askBoard, setAskBoard] = useState(false);
  const [boardDraft, setBoardDraft] = useState<BoardDraft | null>(null);
  const askTimer = useRef(0);
  // 天気を続けて切り替えたとき、古い予報があとから届いて上書きしないように
  const latest = useRef(0);

  useEffect(() => () => clearTimeout(askTimer.current), []);

  /** 今日の予報が決まったら：髪台風の番号、2026 達成の記録と演出、「今夜の髪」用の保存 */
  const settle = useCallback((today: DayForecast, real: boolean, sc: string, date: string) => {
    const { shown, cared, alert } = shownForecast(today, date);
    setTyphoonNo(alert.typhoon ? typhoonNumber(today.date, real) : null);
    let celebrated = false;
    if (shown.total < TARGET) {
      setCelebrate(false);
    } else {
      if (real) setAchieved(markAchieved(today.date, today.score.total >= TARGET ? "forecast" : "care"));
      // 同じ日・同じ天気では 1 回だけ祝う
      const key = `hpa:celebrated:${today.date}:${sc || "real"}`;
      let seen = false;
      try {
        seen = Boolean(sessionStorage.getItem(key));
        if (!seen) sessionStorage.setItem(key, "1");
      } catch {}
      if (!seen) {
        setCelebrate(true);
        celebrated = true;
      }
    }
    // 対策の分は total に入っている（total − 空 ＝ 対策後の髪）
    if (real) {
      const draft: BoardDraft = { date: today.date, sky: today.score.sky, hair: shown.total - today.score.sky, cared };
      syncBoard(draft);
      let shouldAsk = false;
      try {
        if (sessionStorage.getItem("hpa:askBoard") === "1") {
          sessionStorage.removeItem("hpa:askBoard");
          shouldAsk = true;
        }
      } catch {}
      if (shouldAsk && !loadBoardMe()) {
        setBoardDraft(draft);
        clearTimeout(askTimer.current);
        // 2026 達成の紙吹雪やメーター演出のあとにシートを出す
        askTimer.current = window.setTimeout(() => setAskBoard(true), celebrated ? 3400 : 800);
      }
    }
    saveLastForecast({
      date: today.date,
      pressure: today.weather.pressure,
      humidity: today.weather.humidity,
      hairHpa: shown.hair,
      cared,
      advice: today.advice,
      source: today.source,
      demo: !real,
    });
  }, []);

  useEffect(() => {
    setAchieved(loadAchieved());
    setCareDate(loadCareDate());
    setProfile(loadProfile());
    setScenario(loadScenario());
    setSky(loadSkyChoice());
  }, []);

  const load = useCallback(
    async (p: HairProfile, sc: string, c: Coords) => {
      const id = ++latest.current;
      setLoading(true);
      setError("");
      try {
        const q = new URLSearchParams();
        if (sc) q.set("scenario", sc);
        else if (c) {
          q.set("lat", String(c.lat));
          q.set("lon", String(c.lon));
        }
        const wres = await fetch(`/api/weather?${q}`);
        const w = (await wres.json()) as WeatherReport & { error?: string };
        if (!wres.ok) throw new Error(w.error);
        if (id !== latest.current) return;
        const real = w.source !== "demo";
        setReport(w);
        setLoading(false);

        // 数値・メーター・警報は計算式ですぐ出す。対策文はモデルの予報が届いてから
        const key = forecastKey(p, w.today);
        const cached = loadCachedForecast(key);
        const today = cached ?? formulaDay(p, w.today);
        const tomorrow = formulaDay(p, w.tomorrow);
        setDays([today, tomorrow]);
        setPending(!cached);
        // 対策文を待たずに「今夜の髪」に移っても、今見ている予報と比べられるようにする
        settle(today, real, sc, loadCareDate());
        if (cached) return;

        try {
          const fres = await fetch("/api/forecast", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ profile: p, day: w.today }),
          });
          if (!fres.ok) return;
          const { day } = (await fres.json()) as { day: DayForecast };
          if (id !== latest.current || day.source !== "adaption") return;
          saveCachedForecast(key, day);
          setDays([day, tomorrow]);
          settle(day, real, sc, loadCareDate());
        } catch {
          // 対策文を取得できないときは、先に用意した定型文を使う
        } finally {
          if (id === latest.current) setPending(false);
        }
      } catch {
        if (id !== latest.current) return;
        setError("天気を読み込めませんでした。もう一度試すか、右上の雲のボタンからデモの天気を選んでください。");
        setPending(false);
      } finally {
        if (id === latest.current) setLoading(false);
      }
    },
    [settle],
  );

  useEffect(() => {
    if (profile) load(profile, scenario, coords);
  }, [profile, scenario, coords, load]);

  // 低気圧の日は空を曇らせて雨を降らせる。対策文を待たず、天気が届いた時点で変える
  useEffect(() => {
    const skyVal = report && report.today.pressure < 1005 ? "low" : "";
    document.documentElement.dataset.sky = skyVal;
    document.body.dataset.sky = skyVal;
    return () => {
      document.documentElement.dataset.sky = "";
      document.body.dataset.sky = "";
    };
  }, [report]);

  if (profile === undefined) return null;
  if (profile === null) return <Intro />;

  const useHere = () => {
    if (!("geolocation" in navigator)) {
      setError("このブラウザでは現在地を取得できません。");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setScenario("");
        saveScenario("");
        setCoords({ lat: pos.coords.latitude, lon: pos.coords.longitude });
      },
      () => setError("現在地を取得できませんでした。ブラウザの位置情報の設定を確認してください。"),
      { timeout: 8000 },
    );
  };

  const today = days?.[0];
  const tomorrow = days?.[1];
  const current = today && shownForecast(today, careDate);
  const { shown, alert, cared } = current ?? {};
  const script =
    today && shown && alert && report
      ? casterScript({
          hour: new Date().getHours(),
          place: report.place,
          sky: shown.sky,
          humidity: report.today.humidity,
          maxHumidity: report.today.maxHumidity,
          peakHour: report.today.peakHour,
          hair: shown.hair,
          alertTitle: alert.title,
          typhoonNo,
          total: shown.total,
          advice: pending ? "" : today.advice,
        })
      : [];

  const toggleCare = (on: boolean) => {
    if (!today || !report) return;
    const date = on ? today.date : "";
    setCareDate(date);
    saveCareDate(date);
    settle(today, report.source !== "demo", scenario, date);
  };

  return (
    <>
      <NavHead subtitle={`${report?.place ?? "読み込み中"}${today ? ` ・ ${formatDate(today.date)}` : ""}`} title="今日の予報">
        {/* 近くに並ぶガラスのボタンは1枚のガラスにまとめる（GlassEffectContainer） */}
        <div className="glass-group glass">
          <label className="icon-button" title="空の色">
            <SunMoon />
            <select
              aria-label="空の色"
              value={sky}
              onChange={(e) => {
                const v = e.target.value as SkyChoice;
                setSky(v);
                saveSkyChoice(v);
              }}
            >
              <option value="auto">時間に合わせる</option>
              {(Object.keys(PHASE_JA) as Phase[]).map((p) => (
                <option key={p} value={p}>
                  {PHASE_JA[p]}
                </option>
              ))}
            </select>
          </label>
          <label className="icon-button" title="デモの天気">
            <CloudBolt />
            <select
              aria-label="デモの天気"
              value={scenario}
              onChange={(e) => {
                setScenario(e.target.value);
                saveScenario(e.target.value);
              }}
            >
              <option value="">実際の天気</option>
              {Object.entries(DEMO_SCENARIOS).map(([id, s]) => (
                <option key={id} value={id}>
                  デモ：{s.label}
                </option>
              ))}
            </select>
          </label>
          <button type="button" className="icon-button" onClick={useHere} aria-label="現在地の天気にする" title="現在地">
            <Location />
          </button>
        </div>
      </NavHead>

      {error && <p className="error" role="alert">{error}</p>}
      {error && !days && !loading && (
        <button type="button" className="button glass glass-interactive" onClick={() => load(profile, scenario, coords)}>
          天気を再読み込み
        </button>
      )}
      {loading && !days && <LoadingCards />}

      {today && tomorrow && current && (
        <div className={loading ? "forecast is-loading" : "forecast"}>
          <AlertBand alert={current.alert} typhoonNo={typhoonNo} hair={current.shown.hair} />
          <TodayCard day={today} score={current.shown} cared={current.cared} achieved={achieved}>
            <CasterButton lines={script} disabled={pending} />
            <button type="button" className="link-button" onClick={() => setHeadSky(true)}>
              <Camera />
              頭上の空を見る
            </button>
            <ShareButton
              score={shown!}
              date={today.date}
              content={shareContent({ date: today.date, place: report?.place ?? "", score: shown!, alertTitle: alert!.title, cared: !!cared }, formatDate(today.date))}
            />
          </TodayCard>
          <AdviceCard
            day={today}
            weather={report?.today ?? null}
            pending={pending}
            current={current}
            onCare={toggleCare}
            about={`あなたの髪：${HAIR_TYPES[profile.curlIndex]?.ja}・${FRIZZ_JA[profile.frizzLevel]}・${profile.thickness}・${profile.length}。対策の作成：${today.source === "adaption" ? "AI" : "髪質と湿度に応じた定型文"}。天気：${report?.source === "demo" ? "デモ" : "Open-Meteo"}`}
          />
          <TomorrowRow day={tomorrow} length={profile.length} />
        </div>
      )}
      {shown && <Isobars total={shown.total} />}
      {alert && (
        <HeadSky open={headSky} onClose={() => setHeadSky(false)} level={alert.level} label={alert.title || "髪は晴れ"} lines={script} />
      )}
      {shown && <Celebration show={celebrate && shown.total >= TARGET} confettiOnly sky={shown.sky} hair={shown.hair} onDone={endCelebrate} />}
      <BoardJoinSheet open={askBoard} onClose={() => setAskBoard(false)} draft={boardDraft} />
    </>
  );
}

function TodayCard({
  day,
  score,
  cared,
  achieved,
  children,
}: {
  day: DayForecast;
  score: DayForecast["score"];
  cared: boolean;
  achieved: AchieveLog;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const days = Object.keys(achieved).length;
  const sky = useCountUp(score.sky, STANDARD_HPA);
  const hair = useCountUp(score.hair, STANDARD_HPA);
  const total = useCountUp(score.total, TARGET);
  return (
    <section className="card today" aria-labelledby="today-caption">
      <div className="caption-row">
        {/* 式の上に「空・髪・合計」とあるので、見出しは読み上げ用だけにして操作の場所を空ける */}
        <h2 id="today-caption" className="sr-only">
          空と髪の気圧
        </h2>
        <div className="card-actions">
          {children}
          <button type="button" className="link-button" onClick={() => setOpen(true)}>
            {days ? `達成 ${days} 日` : "達成の記録"}
          </button>
        </div>
      </div>
      <div className={score.total >= TARGET ? "equation-wrap is-reached" : "equation-wrap"}>
        <p className="equation" aria-label={`空 ${score.sky} たす 髪 ${score.hair} は ${score.total}`}>
          <span className="term">
            <small>空</small>
            <b className={score.sky < STANDARD_HPA ? "low" : "high"}>{sky}</b>
          </span>
          <span className="op" aria-label="たす">＋</span>
          <span className="term">
            <small>{cared ? "髪（対策後）" : "髪"}</small>
            <b className={score.hair < STANDARD_HPA ? "low" : "high"}>{hair}</b>
          </span>
          <span className="op" aria-label="は">＝</span>
          <span className="term">
            <small>合計</small>
            <b>{total}</b>
          </span>
        </p>
        {score.total >= TARGET && <span className="equation-theme" aria-hidden="true">1013 × 2 ＝ 2026</span>}
      </div>
      {score.total === TARGET && <p className="exact-target">ジャスト 2026</p>}
      <Meter total={score.total} gap={score.gap} score={score.score} />
      <AchieveSheet log={achieved} today={day.date} open={open} onClose={() => setOpen(false)} />
    </section>
  );
}

const OBSERVATIONS = [
  "気象衛星が頭頂部を観測しています…",
  "前髪の等圧線を描いています…",
  "毛先の湿り具合を計算しています…",
];

function PendingAdvice() {
  const [index, setIndex] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setIndex((i) => (i + 1) % OBSERVATIONS.length), 2500);
    return () => clearInterval(timer);
  }, []);
  return (
    <p className="advice clamp advice-pending" role="status">
      <span className="sr-only">髪質に合う対策を考えています。</span>
      <span aria-hidden="true">{OBSERVATIONS[index]}</span>
    </p>
  );
}

type AdviceProps = {
  day: DayForecast;
  weather: DayWeather | null;
  pending: boolean;
  current: ReturnType<typeof shownForecast>;
  onCare: (on: boolean) => void;
  about: string;
};

function AdviceCard({ day, weather, pending, current, onCare, about }: AdviceProps) {
  const { boost, cared, shown } = current;
  const b = day.breakdown;
  const diff = shown.hair - STANDARD_HPA;
  const [open, setOpen] = useState(false);
  return (
    <section className="card">
      <h2 className="advice-head" style={{ "--dot": diff < 0 ? "var(--low)" : "var(--high)" } as React.CSSProperties}>
        1013 hPa との差 {signed(diff)} ・ {diff < 0 ? "低気圧ヘア" : "高気圧ヘア"}
      </h2>
      {pending ? (
        <PendingAdvice key={day.date} />
      ) : (
        <p key={day.advice} className="advice clamp fade-in">
          {day.advice}
        </p>
      )}
      {boost > 0 && (
        <>
          <label className="care">
            <input type="checkbox" switch="" checked={cared} aria-describedby="care-hint" onChange={(e) => onCare(e.target.checked)} />
            <span>対策をした</span>
            <b>+{boost} hPa</b>
          </label>
          <p className="hint" id="care-hint">{pending ? "まもなく対策を表示します。" : "上の対策を試したらオンにしてください。"}</p>
        </>
      )}
      <p className="meta">
        <span>
          日中の平均湿度 {day.weather.humidity}%{weather && weather.maxHumidity >= 65 && ` ・ 最高は ${weather.peakHour}時ごろ ${weather.maxHumidity}%`}
        </span>
        <button type="button" className="link-button" onClick={() => setOpen(true)}>
          くわしく
        </button>
      </p>

      <Sheet title="今日の予報" open={open} onClose={() => setOpen(false)}>
        <p className="sheet-advice">{day.advice}</p>
        <h3 className="sheet-sub">計算のしかた</h3>
        <p>
          髪の hPa = 1013 + 10 ×（1 − うねりやすさ）− 5 − 45 × 膨らみ + 予報の調整値
          <br />
          膨らみ = 湿気への反応 × 湿度の影響
        </p>
        <dl>
          <dt>うねりやすさ</dt>
          <dd>{b.frizzBase.toFixed(2)}（くせと普段の広がりから計算）</dd>
          <dt>湿気への反応</dt>
          <dd>{b.sensitivity.toFixed(2)}（うねりやすさと髪の太さ・長さから計算）</dd>
          <dt>湿度の影響</dt>
          <dd>{b.humidityLoad.toFixed(2)}（50% 以下で 0、90% 以上で 1）</dd>
          <dt>膨らみ</dt>
          <dd>{b.swelling.toFixed(2)}（湿気で髪が広がる度合い）</dd>
          <dt>予報の調整値</dt>
          <dd>{signed(Math.round(b.offset))} hPa（「今夜の髪」の記録と予報のずれから計算）</dd>
        </dl>
        <p className="sheet-note">
          対策前の髪は {b.hairHpa} hPa です。空と髪の合計が {TARGET}（= 2 × 1013）以上なら満点です。
        </p>
        {boost > 0 && (
          <p className="sheet-note">
            湿気による低下は {Math.round(45 * b.swelling)} hPa です。対策で半分ほど抑えられると見込み、{boost} hPa を加えます。
          </p>
        )}
        <h3 className="sheet-sub">根拠</h3>
        <ul className="sheet-note evidence">
          <li>湿度が約 50% を超えるとうねりが出やすくなります（花王）。</li>
          <li>未処理の髪の体積は湿度 65% で約 9%、85% で約 17〜18% 増えます（J. Soc. Cosmet. Chem.）。</li>
          <li>湿度 95% で髪の吸湿量は約 26% に達します（Manich ら）。</li>
          <li>くせ毛は水分の吸い方に偏りがあり、形がゆがみます（SPring-8）。</li>
          <li>気圧が髪に直接作用する根拠は確認できず、髪の計算には使いません。</li>
          <li>太さ・長さ・くせの係数は研究で確かめられていない目安です。「今夜の髪」の記録で予報を調整します。</li>
        </ul>
        <p className="sheet-note">{about}</p>
      </Sheet>
    </section>
  );
}

function TomorrowRow({ day, length }: { day: DayForecast; length: HairProfile["length"] }) {
  const { score } = day;
  const alert = hairAlert(day.hairHpa, day.weather);
  return (
    <section className="card row tomorrow" aria-label="明日の予報">
      <span className="row-day">
        明日
        <small>{formatDate(day.date)}</small>
      </span>
      <span className="row-eq">
        {score.sky} ＋ {score.hair} ＝ {score.total}
        {alert.level !== "none" && <small className={`alert-text alert-${alert.level}`}>{alert.title}</small>}
      </span>
      <span className={score.gap < 0 ? "row-gap low" : "row-gap high"}>{score.gap < 0 ? signed(score.gap) : "達成"}</span>
      <WakeLine hairHpa={day.hairHpa} length={length} />
    </section>
  );
}

/** 天気を待つあいだの仮のカード */
function LoadingCards() {
  return (
    <div className="skeleton" role="status">
      <section className="card">
        <p className="caption">空と髪の気圧を予報しています…</p>
        <span className="bar wide" />
        <span className="bar arc" />
      </section>
      <section className="card">
        <span className="bar" />
        <span className="bar wide" />
        <span className="bar" />
      </section>
    </div>
  );
}

function Intro() {
  return (
    <>
      <NavHead subtitle="2 × 1013 hPa ＝ 2026" title="空と髪の気圧予報" />
      <section className="card intro">
        <p>空の気圧と同じ単位、hPa（ヘクトパスカル）で髪のまとまりを表します。基準は 1013 hPa です。髪がまとまるほど数値は高くなり、1013 以上なら「高気圧ヘア」、未満なら「低気圧ヘア」です。</p>
        <p className="example">
          998 ＋ 1004 ＝ 2002 <span>/ 2026</span>
        </p>
        <p>空と髪の合計が 2026 以上なら満点です。届かない日は、湿度と髪質に合う対策で満点を目指しましょう。</p>
      </section>
      <section className="card intro">
        <h2 className="caption">使い方</h2>
        <ol>
          <li>「髪の登録」で正面・右・左から撮るか、髪質を自分で選びます。</li>
          <li>朝は「予報」で今日と明日の気圧と髪のまとまりを確認します。</li>
          <li>夜は「今夜の髪」で広がりを記録します。予報とのずれを次の予報に反映します。</li>
        </ol>
      </section>
      <Link href="/setup" className="button glass glass-prominent glass-interactive">
        髪を登録する
      </Link>
    </>
  );
}
