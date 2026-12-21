import { NextResponse, type NextRequest } from "next/server";
import { checkEntry } from "@/lib/board";
import { deleteEntries, readBoard, upsertEntry } from "@/lib/boardDb";

// みんなの髪気圧ランキング。GET で今日の順位、POST で自分の今日の結果を入れる（同じ端末・同じ日は上書き）、DELETE で参加をやめる。

const today = () => new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Tokyo" }).format(new Date());
const idOf = (req: NextRequest) => {
  const id = req.nextUrl.searchParams.get("id");
  return id && /^[a-z0-9-]{8,64}$/.test(id) ? id : null;
};

// 公開 URL なので、同じ端末から短い間に何度も送られたら断る（1 分に 20 回まで）
const recent = new Map<string, number[]>();
function tooMany(id: string) {
  const now = Date.now();
  const list = (recent.get(id) ?? []).filter((t) => now - t < 60_000);
  list.push(now);
  recent.set(id, list);
  if (recent.size > 5000) recent.clear();
  return list.length > 20;
}

export async function GET(req: NextRequest) {
  return NextResponse.json(readBoard(today(), idOf(req)));
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const entry = checkEntry(body, today());
  if (typeof entry === "string") return NextResponse.json({ error: entry }, { status: 400 });
  if (tooMany(entry.id)) return NextResponse.json({ error: "少し待ってからもう一度送ってください" }, { status: 429 });
  upsertEntry(entry);
  return NextResponse.json(readBoard(entry.date, entry.id));
}

export async function DELETE(req: NextRequest) {
  const id = idOf(req);
  if (!id) return NextResponse.json({ error: "端末の番号が正しくありません" }, { status: 400 });
  deleteEntries(id);
  return NextResponse.json({ ok: true });
}
