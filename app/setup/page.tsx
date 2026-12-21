"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { loadFaceLandmarker } from "@/lib/headPose";
import { AnalyzeProgress, emptyProgress, reduceProgress, type ProgressState } from "@/components/AnalyzeProgress";
import { GuidedCamera, primeCamera, STEPS, type Shots } from "@/components/GuidedCamera";
import { Camera, FaceDir } from "@/components/Icons";
import { NavHead } from "@/components/NavHead";
import { isComplete, PhotoTriple, type Triple } from "@/components/PhotoTriple";
import { analyzeOnServer, fetchStatus, type ApiStatus } from "@/lib/analyzeClient";
import { FRIZZ_JA, HAIR_TYPES, type HairProfile, type Length, type Thickness } from "@/lib/hpa";
import { loadProfile, saveProfile, saveScenario } from "@/lib/store";

const THICKNESS: Thickness[] = ["細い", "普通", "太い"];
const LENGTHS: Length[] = ["ショート", "ミディアム", "セミロング", "ロング"];

type Result = { curlIndex: number; frizzLevel: number; source: HairProfile["source"]; autoLength: boolean; autoThickness: boolean };

function Segmented<T extends string | number>({
  legend,
  name,
  options,
  value,
  onChange,
  format = String,
  note,
}: {
  legend: string;
  name: string;
  options: readonly T[];
  value: T;
  onChange: (v: T) => void;
  format?: (v: T) => string;
  note?: string;
}) {
  return (
    <fieldset className="segmented">
      <legend>
        {legend}
        {note && <small>{note}</small>}
      </legend>
      <div className="segments">
        {options.map((o) => (
          <label key={String(o)}>
            <input type="radio" name={name} checked={o === value} onChange={() => onChange(o)} />
            {format(o)}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export default function Setup() {
  const router = useRouter();
  const [status, setStatus] = useState<ApiStatus | null>(null);
  const [existing, setExisting] = useState<HairProfile | null>(null);
  const [mode, setMode] = useState<"camera" | "files" | "manual">("camera");
  const [cameraOpen, setCameraOpen] = useState(false);
  const [files, setFiles] = useState<Triple>({});
  const [thickness, setThickness] = useState<Thickness>("普通");
  const [length, setLength] = useState<Length>("ミディアム");
  const [curlIndex, setCurlIndex] = useState(2);
  const [frizzLevel, setFrizzLevel] = useState(1);
  const [result, setResult] = useState<Result | null>(null);
  const [progress, setProgress] = useState<ProgressState | null>(null);
  const [error, setError] = useState<{ message: string; hint?: string } | null>(null);

  useEffect(() => {
    const p = loadProfile();
    if (p) {
      setExisting(p);
      setThickness(p.thickness);
      setLength(p.length);
      setCurlIndex(p.curlIndex);
      setFrizzLevel(p.frizzLevel);
    }
    fetchStatus()
      .then((s) => {
        setStatus(s);
        if (!s.youcam) setMode("manual");
        // 顔のモデル（約 15MB）を先に読み込んでおき、カメラを開いたらすぐ判定できるようにする
        else setTimeout(() => loadFaceLandmarker().catch(() => {}), 800);
      })
      .catch(() => {
        setStatus({ youcam: false, adaption: false, model: null });
        setMode("manual");
      });
  }, []);

  const analyze = async (photos: Shots) => {
    if (!photos.front || !photos.right || !photos.left) return;
    const total = photos.wide ? 4 : 3;
    setProgress(emptyProgress(total));
    setResult(null);
    setError(null);
    try {
      const r = await analyzeOnServer({ front: photos.front, right: photos.right, left: photos.left, wide: photos.wide }, (p) =>
        setProgress((prev) => reduceProgress(prev ?? emptyProgress(total), p)),
      );
      if (!r.ok) {
        setError({ message: r.error, hint: r.hint });
        return;
      }
      const a = r.analysis;
      if (a.length) setLength(a.length.value);
      if (a.density) setThickness(a.density.thickness);
      setResult({
        curlIndex: a.hairType.curlIndex,
        frizzLevel: a.frizz.mapping,
        source: "youcam",
        autoLength: Boolean(a.length),
        autoThickness: Boolean(a.density),
      });
    } catch {
      setError({ message: "分析に失敗しました。通信状況を確かめてください。" });
    } finally {
      setProgress(null);
    }
  };

  const save = (r: Pick<Result, "curlIndex" | "frizzLevel" | "source">) => {
    saveProfile({
      curlIndex: r.curlIndex,
      frizzLevel: r.frizzLevel,
      source: r.source,
      typeLabel: HAIR_TYPES[r.curlIndex].term,
      thickness,
      length,
      offset: existing?.offset ?? 0,
      createdAt: new Date().toISOString(),
    });
    // 計測直後は実際の天気で今日の結果を出し、「ランキングに追加しますか？」を出す
    saveScenario("");
    try {
      sessionStorage.setItem("hpa:askBoard", "1");
    } catch {}
    router.push("/");
  };

  const busy = progress !== null;

  return (
    <>
      <NavHead subtitle={existing ? "登録した髪質を変更できます" : "はじめに一度だけ"} title="髪の登録" />

      {/* 1. 撮る */}
      {mode === "camera" && !result && !busy && (
        <>
          <section className="card">
            <h2 className="caption">顔を左右に向けて撮る</h2>
            <ol className="shot-guide">
              {STEPS.map((s, i) => (
                <li key={s.key} style={{ "--i": i } as React.CSSProperties}>
                  <FaceDir dir={s.key} />
                  {s.label}
                </li>
              ))}
            </ol>
            <p className="hint">髪を下ろし、スマホを正面に構えてください。顔をゆっくり右、左の順に向けて正面に戻すと、自動で撮影します。緑の範囲に近づくと振動が速くなります。写真は分析のために YouCam に送り、アプリには保存しません。</p>
          </section>
          <button type="button" className="button glass glass-prominent glass-interactive button-icon" onClick={() => (primeCamera(), setCameraOpen(true))}>
            <Camera />
            {error ? "もう一度撮る" : "撮影をはじめる"}
          </button>
        </>
      )}

      {mode === "files" && !result && !busy && (
        <>
          <section className="card">
            <h2 className="caption">写真を 3 枚選ぶ</h2>
            <PhotoTriple value={files} onChange={setFiles} />
            <p className="hint">正面と、右・左に約 45° ずつ顔を向けた写真を選んでください。YouCam が正面の写真から髪の長さを判定します。</p>
          </section>
          <button type="button" className="button glass glass-prominent glass-interactive" disabled={!isComplete(files)} onClick={() => analyze(files)}>
            写真で髪質を調べる
          </button>
        </>
      )}

      {/* 2. 分析の進み具合 */}
      {progress && <AnalyzeProgress progress={progress} keys={["type", "frizz", "length", "density"]} />}

      {error && !busy && (
        <p className="error" role="alert">
          {error.message}
          {error.hint && <br />}
          {error.hint}
        </p>
      )}

      {/* 3. 結果 */}
      {result && (
        <>
          <section className="card result" aria-live="polite">
            <h2 className="caption">写真からわかった髪質</h2>
            <p className="result-main">
              <strong>{HAIR_TYPES[result.curlIndex].ja}</strong>
              <span>{FRIZZ_JA[result.frizzLevel]}</span>
            </p>
            <Segmented legend="長さ" note={result.autoLength ? "写真から判定" : "選んでください"} name="length" options={LENGTHS} value={length} onChange={setLength} />
            <Segmented legend="太さ" note={result.autoThickness ? "髪の量から推定" : "選んでください"} name="thickness" options={THICKNESS} value={thickness} onChange={setThickness} />
          </section>
          <button type="button" className="button glass glass-prominent glass-interactive" onClick={() => save(result)}>
            登録して予報を見る
          </button>
        </>
      )}

      {/* 髪質を自分で選ぶ */}
      {mode === "manual" && (
        <>
          <section className="card">
            <h2 className="caption">髪質を選ぶ</h2>
            {status && !status.youcam && <p className="hint">今は写真を分析できません。下の項目から髪質を選んでください。</p>}
            <label className="select-field">
              <span>くせの強さ</span>
              <select value={curlIndex} onChange={(e) => setCurlIndex(Number(e.target.value))}>
                {HAIR_TYPES.map((t, i) => (
                  <option key={t.mapping} value={i}>
                    {t.ja}
                  </option>
                ))}
              </select>
            </label>
            <Segmented legend="ふだんの広がり" name="frizz" options={[0, 1, 2, 3] as const} value={frizzLevel as 0 | 1 | 2 | 3} onChange={setFrizzLevel} format={(v) => FRIZZ_JA[v]} />
            <Segmented legend="太さ" name="thickness" options={THICKNESS} value={thickness} onChange={setThickness} />
            <Segmented legend="長さ" name="length" options={LENGTHS} value={length} onChange={setLength} />
          </section>
          <button type="button" className="button glass glass-prominent glass-interactive" onClick={() => save({ curlIndex, frizzLevel, source: "manual" })}>
            登録して予報を見る
          </button>
        </>
      )}

      {status?.youcam && !busy && (
        <nav className="alt-links" aria-label="ほかの登録のしかた">
          {result || mode !== "camera" ? (
            <button type="button" className="text-button" onClick={() => (setResult(null), setError(null), setMode("camera"))}>
              {result ? "カメラで撮り直す" : "カメラで撮る"}
            </button>
          ) : null}
          {mode !== "files" && (
            <button type="button" className="text-button" onClick={() => (setResult(null), setMode("files"))}>
              写真を選ぶ
            </button>
          )}
          {mode !== "manual" && (
            <button type="button" className="text-button" onClick={() => (setResult(null), setMode("manual"))}>
              髪質を自分で選ぶ
            </button>
          )}
        </nav>
      )}

      <GuidedCamera
        open={cameraOpen}
        wide
        onClose={() => setCameraOpen(false)}
        onDone={(shots) => {
          setCameraOpen(false);
          analyze(shots);
        }}
      />
    </>
  );
}
