import { NextResponse, type NextRequest } from "next/server";
import { analyzeFrizz, analyzeHair, hintFor, YouCamError, type Progress } from "@/lib/youcam";

export const maxDuration = 120;

/**
 * 写真を受け取って YouCam で分析する。
 * 進み具合を 1 行 1 JSON（NDJSON）で流し、最後に結果かエラーを送る。
 */
export async function POST(req: NextRequest) {
  const form = await req.formData();
  const [front, right, left] = ["front", "right", "left"].map((k) => form.get(k));
  const wide = form.get("wide");
  if (![front, right, left].every((f): f is File => f instanceof File && f.size > 0)) {
    return NextResponse.json({ error: "正面・右・左の 3 枚が必要です" }, { status: 400 });
  }

  if (!process.env.YOUCAM_API_KEY) {
    return NextResponse.json({ error: "今は写真で分析できないため、自分で選んでください。", code: "NoApiKey" }, { status: 503 });
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      let closed = false;
      // 長さ・髪の量は失敗しても続ける作業なので、結果を返したあとに進み具合が届くことがある
      const send = (obj: unknown) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(JSON.stringify(obj) + "\n"));
        } catch {
          closed = true;
        }
      };
      try {
        const photos = { front: front as File, right: right as File, left: left as File, wide: wide instanceof File && wide.size > 0 ? wide : undefined };
        const onProgress = (p: Progress) => send({ type: "progress", ...p });
        // 「今夜の髪」（mode=frizz）は広がりだけ。クレジットを節約する
        if (form.get("mode") === "frizz") send({ type: "result", frizz: await analyzeFrizz(photos, onProgress) });
        else send({ type: "result", analysis: await analyzeHair(photos, onProgress) });
      } catch (e) {
        const code = e instanceof YouCamError ? e.code : undefined;
        const message = e instanceof Error ? e.message : "分析に失敗しました";
        console.error("YouCam", code, message);
        const hint = hintFor(code);
        // 英語の原文はログに残し、画面には日本語の案内を出す
        send({ type: "error", error: hint ? "写真を分析できませんでした。" : "写真を分析できませんでした。時間をおいて、もう一度試してください。", code, hint });
      } finally {
        closed = true;
        try {
          controller.close();
        } catch {}
      }
    },
  });

  return new Response(stream, { headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" } });
}
