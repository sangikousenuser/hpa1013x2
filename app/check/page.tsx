"use client";

import { NavHead } from "@/components/NavHead";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { AnalyzeProgress, emptyProgress, reduceProgress, type ProgressState } from "@/components/AnalyzeProgress";
import { BoardJoinSheet } from "@/components/BoardJoin";
import { GuidedCamera, primeCamera, type Shots } from "@/components/GuidedCamera";
import { Celebration } from "@/components/Celebration";
import { ArrowRight, Camera } from "@/components/Icons";
import { Sheet } from "@/components/Sheet";
import { SYSTEM_PROMPT, toModelInput } from "@/lib/adaption";
import { analyzeFrizzOnServer, fetchStatus } from "@/lib/analyzeClient";
import { syncBoard } from "@/lib/boardClient";
import { formatDate, signed } from "@/lib/format";
import { FRIZZ_JA, frizzBase, observedHairHpa, TARGET, updateOffset, type HairProfile } from "@/lib/hpa";
import { loadBoardMe, loadHistory, loadLastForecast, loadProfile, markAchieved, saveHistory, saveProfile, type BoardDraft, type CheckRecord, type LastForecast } from "@/lib/store";

/** 髪の hPa を、いちばん近い広がりの段階（0〜3）に直す（observedHairHpa の逆） */
function frizzLevelOf(profile: HairProfile, hpa: number) {
  const step = observedHairHpa(profile, 0) - observedHairHpa(profile, 1);
  return Math.min(3, Math.max(0, Math.round((observedHairHpa(profile, 0) - hpa) / step)));
}

export default function Check() {
  const [profile, setProfile] = useState<HairProfile | null>(null);
  const [forecast, setForecast] = useState<LastForecast | null>(null);
  const [history, setHistory] = useState<CheckRecord[]>([]);
  const [level, setLevel] = useState<number | null>(null);
  const [method, setMethod] = useState<CheckRecord["method"]>("self");
  const [youcam, setYoucam] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [progress, setProgress] = useState<ProgressState | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState<CheckRecord | null>(null);
  const [ready, setReady] = useState(false);
  const [celebrate, setCelebrate] = useState(false);
  const endCelebrate = useCallback(() => setCelebrate(false), []);
  const [askBoard, setAskBoard] = useState(false);
  const [boardDraft, setBoardDraft] = useState<BoardDraft | null>(null);
  const askTimer = useRef(0);

  useEffect(() => () => clearTimeout(askTimer.current), []);

  useEffect(() => {
    setProfile(loadProfile());
    const last = loadLastForecast();
    const today = new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Tokyo" });
    setForecast(last?.date === today ? last : null);
    setHistory(loadHistory());
    setReady(true);
    fetchStatus()
      .then((s) => setYoucam(s.youcam))
      .catch(() => setYoucam(false));
  }, []);

  if (!ready) return null;

  if (!profile || !forecast) {
    return (
      <>
        <NavHead subtitle="朝の予報は当たった？" title="今夜の髪" />
        <section className="card">
          <p className="advice">
            {profile
              ? "朝に予報を見た日の夜、髪が実際にどうなったかをここで記録します。まずは今日の予報を見てください。"
              : "まずは髪を登録してください。予報を見た日の夜に、髪が実際にどうなったかをここで記録します。"}
          </p>
        </section>
        <Link href={profile ? "/" : "/setup"} className="button glass glass-prominent glass-interactive">
          {profile ? "今日の予報を見る" : "髪を登録する"}
        </Link>
      </>
    );
  }

  const observed = level === null ? null : observedHairHpa(profile, level);
  const diff = observed === null ? null : observed - forecast.hairHpa;
  // 同じ日をやり直したときは、その日の記録前の調整値から計算し直す（二重に調整しない）
  const prior = history.find((h) => h.date === forecast.date);
  const baseOffset = prior?.offsetBefore ?? profile.offset;
  const nextOffset = observed === null ? baseOffset : updateOffset(baseOffset, forecast.hairHpa, observed);
  // 予報と実際をくらべた一言。hPa の差ではなく、広がり方の言葉で伝える
  const verdict = diff === null ? "" : Math.abs(diff) <= 5 ? "予報どおりでした。" : diff < 0 ? "予報より広がりました。" : "予報よりまとまりました。";
  const shift = saved ? saved.offsetAfter - saved.offsetBefore : nextOffset - baseOffset;
  const nextTime = Math.round(shift) < 0 ? "少し広がりやすめに" : Math.round(shift) > 0 ? "少しまとまりやすめに" : "今と同じように";

  const analyze = async (photos: Shots) => {
    if (!photos.front || !photos.right || !photos.left) return;
    setProgress(emptyProgress(3));
    setError("");
    try {
      const r = await analyzeFrizzOnServer({ front: photos.front, right: photos.right, left: photos.left }, (p) =>
        setProgress((prev) => reduceProgress(prev ?? emptyProgress(3), p)),
      );
      if (!r.ok) {
        setError([r.error, r.hint].filter(Boolean).join(" "));
        return;
      }
      setLevel(r.frizz.mapping);
      setMethod("youcam");
      setSaved(null);
    } catch {
      setError("分析に失敗しました。通信状況を確かめてください。");
    } finally {
      setProgress(null);
    }
  };

  const record = () => {
    if (level === null || observed === null) return;
    const rec: CheckRecord = {
      date: forecast.date,
      pressure: forecast.pressure,
      humidity: forecast.humidity,
      forecast: forecast.hairHpa,
      observed,
      observedFrizz: level,
      method,
      offsetBefore: baseOffset,
      offsetAfter: nextOffset,
      advice: forecast.advice,
    };
    const next = [...history.filter((h) => h.date !== rec.date), rec];
    saveHistory(next);
    setHistory(next);
    const updated = { ...profile, offset: nextOffset };
    saveProfile(updated);
    setProfile(updated);
    setSaved(rec);
    let celebrated = false;
    if (forecast.pressure + observed >= TARGET) {
      if (!forecast.demo) markAchieved(forecast.date, "actual");
      setCelebrate(true);
      celebrated = true;
    }
    if (!forecast.demo) {
      const draft: BoardDraft = { date: forecast.date, sky: forecast.pressure, hair: observed, cared: false };
      syncBoard(draft);
      if (!loadBoardMe()) {
        setBoardDraft(draft);
        clearTimeout(askTimer.current);
        askTimer.current = window.setTimeout(() => setAskBoard(true), celebrated ? 3400 : 450);
      }
    }
  };

  const meanError = history.length ? Math.round(history.reduce((s, h) => s + Math.abs(h.observed - h.forecast), 0) / history.length) : null;

  const exportable = history.filter((h) => h.advice);

  // 今夜の髪の記録を、Adaption で追加学習できる JSONL にする
  const exportJsonl = () => {
    const lines = exportable.map((h) => {
      const input = toModelInput(profile, { pressure: h.pressure, humidity: h.humidity }, h.forecast, frizzBase(profile));
      return JSON.stringify({
        system: SYSTEM_PROMPT,
        prompt: JSON.stringify(input),
        completion: JSON.stringify({ hair_hpa: h.observed, advice: h.advice }),
      });
    });
    const blob = new Blob([lines.join("\n") + "\n"], { type: "application/jsonl" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `hair-hpa-checks-${new Date().toISOString().slice(0, 10)}.jsonl`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <>
      <NavHead subtitle="朝の予報は当たった？" title="今夜の髪" />

      <section className="card" aria-live="polite">
        <h2 className="caption">{formatDate(forecast.date)} の髪</h2>
        <div className="compare words">
          <span className="term">
            <small>{forecast.cared ? "朝の予報（対策後）" : "朝の予報"}</small>
            <b className="dim">{FRIZZ_JA[frizzLevelOf(profile, forecast.hairHpa)]}</b>
            <span className="hpa">{forecast.hairHpa} hPa</span>
          </span>
          <ArrowRight />
          <span className="term">
            <small>実際の髪</small>
            <b className={level === null ? "dim" : observed! < 1013 ? "low" : "high"}>{level === null ? "—" : FRIZZ_JA[level]}</b>
            {observed !== null && <span className="hpa">{observed} hPa</span>}
          </span>
        </div>
        <p className="advice">
          {diff === null
            ? "朝の予報とくらべて、いまの髪はどうですか？ 記録するほど、予報があなたの髪に合っていきます。"
            : saved
              ? `記録しました。次からは、あなたの髪を${nextTime}予報します。`
              : `${verdict}記録すると、次からはあなたの髪を${nextTime}予報します。`}
        </p>
      </section>

      {progress ? (
        <AnalyzeProgress progress={progress} keys={["frizz"]} />
      ) : (
        <section className="card">
          <fieldset className="choice-list">
            <legend>
              いまの髪の広がり
              {method === "youcam" && level !== null && <small>写真で判定</small>}
            </legend>
            {FRIZZ_JA.map((label, i) => (
              <label key={label}>
                <input
                  type="radio"
                  name="frizz"
                  checked={level === i}
                  onChange={() => {
                    setLevel(i);
                    setMethod("self");
                    setSaved(null);
                  }}
                />
                <span>{label}</span>
                <span className="value">{observedHairHpa(profile, i)} hPa</span>
              </label>
            ))}
          </fieldset>
        </section>
      )}

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}

      <div className="button-row">
        {youcam && (
          <button type="button" className="button button-glass glass glass-interactive button-icon" disabled={progress !== null} onClick={() => (primeCamera(), setCameraOpen(true))} aria-label="カメラで広がりを判定">
            <Camera />
            写真で判定
          </button>
        )}
        <button type="button" className="button glass glass-prominent glass-interactive" disabled={level === null || saved !== null || progress !== null} onClick={record}>
          {saved ? "記録しました" : "記録する"}
        </button>
      </div>

      {history.length > 0 && (
        <button type="button" className="text-button" onClick={() => setHistoryOpen(true)}>
          これまでの記録（{history.length} 回）
        </button>
      )}

      <Sheet title="今夜の髪の記録" open={historyOpen} onClose={() => setHistoryOpen(false)}>
        <p className="rank-note">予報と実際のずれは、平均 {meanError} hPa です。</p>
        <ul className="history">
          {history
            .slice(-14)
            .reverse()
            .map((h) => (
              <li key={h.date}>
                <span>{formatDate(h.date)}</span>
                <span>
                  予報 {FRIZZ_JA[frizzLevelOf(profile, h.forecast)]} → 実際 {FRIZZ_JA[h.observedFrizz] ?? FRIZZ_JA[frizzLevelOf(profile, h.observed)]}（{signed(h.observed - h.forecast)} hPa）
                </span>
              </li>
            ))}
        </ul>
        {!exportable.length && <p className="sheet-note">対策文のある記録ができると書き出せます。</p>}
        <button type="button" className="text-button" onClick={exportJsonl} disabled={!exportable.length}>
          記録を学習用に書き出す（JSONL）
        </button>
      </Sheet>

      <Celebration show={celebrate} sky={forecast.pressure} hair={observed ?? 0} onDone={endCelebrate} />
      <BoardJoinSheet open={askBoard} onClose={() => setAskBoard(false)} draft={boardDraft} />

      <GuidedCamera
        open={cameraOpen}
        onClose={() => setCameraOpen(false)}
        onDone={(shots) => {
          setCameraOpen(false);
          analyze(shots);
        }}
      />
    </>
  );
}
