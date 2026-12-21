"""Adaption で「髪の hPa」予報モデルを学習する。

    python3 -m venv scripts/adaption/.venv
    scripts/adaption/.venv/bin/pip install adaption
    export ADAPTION_API_KEY=...

    # 1. 学習データを用意する（どちらか、または両方）
    node --experimental-strip-types scripts/adaption/make-dataset.ts 1500     # 計算式から網羅的に作る
    #    「今夜の髪」の「記録を学習用に書き出す（JSONL）」で、実際の髪の記録も足せる

    # 2. アップロードして AutoScientist を走らせる
    scripts/adaption/.venv/bin/python scripts/adaption/train.py upload scripts/adaption/out/hair-hpa-grid.csv
    scripts/adaption/.venv/bin/python scripts/adaption/train.py invent --rows 300   # Invent a Dataset で言い回しを増やす
    scripts/adaption/.venv/bin/python scripts/adaption/train.py adapt <dataset_id>   # 対策文を具体的に書き直す（勝率を上げる）
    scripts/adaption/.venv/bin/python scripts/adaption/train.py export-adapted <adapt が返した dataset_id>
    scripts/adaption/.venv/bin/python scripts/adaption/train.py upload scripts/adaption/out/hair-hpa-adapted.csv
    scripts/adaption/.venv/bin/python scripts/adaption/train.py run <dataset_id>
    scripts/adaption/.venv/bin/python scripts/adaption/train.py status <run_id>
    scripts/adaption/.venv/bin/python scripts/adaption/train.py download <run_id>
"""

import argparse
import json
import sys
from pathlib import Path

from adaption import Adaption

OUT = Path(__file__).parent / "out"

INVENT_PROMPT = """\
日本の天気（海面気圧 hPa と相対湿度 %）と、ある人の髪質（くせの強さ、ふだんの広がり、髪の太さ、長さ）から、
その日の髪のまとまりを「髪の hPa」で予報するデータを作る。
1013 hPa が普通で、まとまるほど高く（調整前の最大は 1018）、うねって広がるほど低く（台風・梅雨の日のくせ毛で 950 程度）なる。
湿度の影響は 50% 以下で 0、90% 以上で 1 とし、その間は直線的に増やす。気圧は髪の予報に使わない。直毛は湿度が上がってもあまり下がらない。

prompt は次の JSON だけ:
{"hair":{"type":"…","thickness":"細い|普通|太い","length":"ショート|ミディアム|セミロング|ロング","frizz_base":0〜1},
 "weather":{"pressure_hpa":950〜1035,"humidity":15〜100},"reference_hair_hpa":計算式による目安}
completion は次の JSON だけ:
{"hair_hpa":整数,"advice":"その日の髪への具体的な対策を日本語で1〜3文。スタイリング剤・まとめ髪・乾かし方など、髪質と長さに合ったもの。断定しすぎない"}
台風・梅雨・夕立・冬晴れ・乾燥した日・蒸し暑い日をまんべんなく含める。"""


# 計算式の定型文のままだと、評価で元のモデルとほぼ互角（勝率 0.52）だった。
# Adapt で対策文を髪質・太さ・長さに合わせた具体的なものに書き直してから学習する。
ADAPT_BLUEPRINT = """\
あなたは美容師の経験がある「髪のコンディション予報士」です。入力の髪質と天気から、その日の髪の予報を出します。

出力のきまり:
- JSON を 1 つだけ出す。前置き・説明・コードブロックは付けない。形は {"hair_hpa": 整数, "advice": "文字列"}。
- hair_hpa は入力の reference_hair_hpa と同じ整数にする（アプリの計算式と合わせるため）。
- advice は自然な日本語で 2〜3 文、全体で 80〜140 字ほど。

advice の中身:
1. まず、今日の髪がどうなりそうかを、湿度とその人の髪質（くせの強さ、太さ、長さ）と結びつけて一言で言う。
2. 次に、その人の髪に合った具体的な対策を 1〜2 個。スタイリング剤の種類と量の目安、つける場所（根元・中間・毛先）、乾かし方、まとめ方など。
   - 細い髪には重いオイルやバームを多く勧めない。太い・くせの強い髪には保湿力の高いものを勧める。
   - ショートは結ぶ提案をしない。セミロング・ロングはまとめ髪も選べる。
   - 乾燥した日は静電気と保湿、湿度の高い日はうねり・広がり対策、台風や梅雨の極端な日は崩れにくい髪型を優先する。
   - hair_hpa が 1013 前後で湿度もふつうなら、やりすぎない軽い提案にとどめる。
3. 気圧を髪の状態や対策の根拠にしない。です・ます調で書く。
- 断定しすぎず「目安」として伝える。毎回同じ言い回しにしない。医療的な断定はしない。"""


def client() -> Adaption:
    return Adaption()  # ADAPTION_API_KEY を環境変数から読む


def to_csv_if_jsonl(path: Path) -> Path:
    """アプリが書き出す JSONL（system / prompt / completion）を prompt, completion の CSV にそろえる"""
    if path.suffix != ".jsonl":
        return path
    import csv

    out = OUT / (path.stem + ".csv")
    OUT.mkdir(exist_ok=True)
    with path.open() as src, out.open("w", newline="") as dst:
        w = csv.writer(dst)
        w.writerow(["prompt", "completion"])
        for line in src:
            if line.strip():
                r = json.loads(line)
                w.writerow([f"{r['system']}\n\n{r['prompt']}", r["completion"]])
    return out


def cmd_upload(a):
    c = client()
    path = to_csv_if_jsonl(Path(a.path))
    ds = c.datasets.upload_file(
        str(path),
        processing_mode="raw",
        column_mapping={"prompt": "prompt", "completion": "completion"},
    )
    print("dataset:", ds.dataset_id)
    st = c.datasets.wait_for_completion(ds.dataset_id)
    print("status:", st.status, "rows:", st.row_count)
    print("次:  train.py run", ds.dataset_id)


def cmd_adapt(a):
    """Adapt で completion（対策文）を書き直す。--estimate ならクレジットの見積もりだけ"""
    c = client()
    res = c.datasets.adapt(
        a.dataset_id,
        estimate=a.estimate,
        column_mapping={"prompt": "prompt", "completion": "completion"},
        # prompt はアプリが送る形と同じにしておきたいので言い換えない
        recipe_specification={"recipes": {"prompt_rephrase": False, "reasoning_traces": False}},
        brand_controls={"length": "concise", "blueprint": ADAPT_BLUEPRINT},
    )
    print(json.dumps(res.model_dump(), ensure_ascii=False, indent=2, default=str))
    if a.estimate:
        return
    st = c.datasets.wait_for_completion(a.dataset_id, timeout=3 * 3600)
    print("status:", st.status, "rows:", st.row_count)
    print("次:  train.py run", a.dataset_id)


def cmd_export_adapted(a):
    """Adapt の結果（enhanced_completion）を、壊れた行を除いて prompt, completion の CSV にする"""
    import csv

    OUT.mkdir(exist_ok=True)
    raw = OUT / f"{a.dataset_id}.jsonl"
    client().datasets.download(a.dataset_id, file_format="jsonl").write_to_file(raw)
    dest = OUT / "hair-hpa-adapted.csv"
    kept = dropped = 0
    with raw.open() as src, dest.open("w", newline="") as dst:
        w = csv.writer(dst)
        w.writerow(["prompt", "completion"])
        for line in src:
            if not line.strip():
                continue
            r = json.loads(line)
            try:
                j = json.loads(r.get("enhanced_completion") or "")
                assert isinstance(j["hair_hpa"], int) and isinstance(j["advice"], str)
            except (ValueError, KeyError, AssertionError):
                dropped += 1
                continue
            # prompt はアプリが送る元の形のまま使う
            w.writerow([r["prompt"], json.dumps({"hair_hpa": j["hair_hpa"], "advice": j["advice"]}, ensure_ascii=False)])
            kept += 1
    print(f"saved: {dest}（{kept} 行、壊れた {dropped} 行を除外）")
    print("次:  train.py upload", dest)


def cmd_invent(a):
    c = client()
    ds = c.datasets.invent(dataset_prompt=INVENT_PROMPT, rows=a.rows, name="hair-hpa-invented")
    print("dataset:", ds.id)
    st = c.datasets.wait_for_completion(ds.id)
    print("status:", st.status, "rows:", st.row_count)
    print("次:  train.py run", ds.id)


def cmd_models(_):
    for m in client().autoscientist.list_models():
        print(m)


def cmd_run(a):
    run = client().autoscientist.create(
        dataset_id=a.dataset_id,
        model=a.model,
        training_method="instruction",
        column_mapping={"prompt": "prompt", "completion": "completion"},
        max_iterations=a.iterations,
    )
    print("run:", run.id, "status:", run.status)
    print("進み具合:  train.py status", run.id)


def cmd_status(a):
    run = client().autoscientist.get(a.run_id)
    print(json.dumps(run.model_dump(), ensure_ascii=False, indent=2, default=str))


def cmd_download(a):
    OUT.mkdir(exist_ok=True)
    dest = OUT / f"{a.run_id}.tgz"
    with client().autoscientist.with_streaming_response.download(a.run_id) as res:
        res.stream_to_file(dest)
    print("saved:", dest)


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = p.add_subparsers(dest="cmd", required=True)
    s = sub.add_parser("upload", help="CSV か JSONL をアップロードする")
    s.add_argument("path")
    s.set_defaults(fn=cmd_upload)
    s = sub.add_parser("adapt", help="Adapt で対策文を書き直す")
    s.add_argument("dataset_id")
    s.add_argument("--estimate", action="store_true", help="見積もりだけ")
    s.set_defaults(fn=cmd_adapt)
    s = sub.add_parser("export-adapted", help="Adapt の結果を学習用 CSV にする")
    s.add_argument("dataset_id", help="adapt が返した dataset_id")
    s.set_defaults(fn=cmd_export_adapted)
    s = sub.add_parser("invent", help="Invent a Dataset でデータを作る")
    s.add_argument("--rows", type=int, default=300)
    s.set_defaults(fn=cmd_invent)
    s = sub.add_parser("models", help="AutoScientist で使えるモデルを見る")
    s.set_defaults(fn=cmd_models)
    s = sub.add_parser("run", help="AutoScientist を走らせる")
    s.add_argument("dataset_id")
    # 日本語の対策文を出せて、考える（reasoning）段階がなく速い 9B を既定にする
    s.add_argument("--model", default="Qwen/Qwen3.5-9B", help="ベースモデル（train.py models で一覧）")
    s.add_argument("--iterations", type=int, default=3, help="学習を繰り返す最大回数")
    s.set_defaults(fn=cmd_run)
    s = sub.add_parser("status")
    s.add_argument("run_id")
    s.set_defaults(fn=cmd_status)
    s = sub.add_parser("download", help="学習済みのチェックポイント（tgz）を落とす")
    s.add_argument("run_id")
    s.set_defaults(fn=cmd_download)
    a = p.parse_args()
    a.fn(a)


if __name__ == "__main__":
    sys.exit(main())
