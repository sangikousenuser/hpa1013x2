"""AutoScientist で学習した LoRA を元の Qwen3.5-9B に足し込み、MLX で動かせる形にする。

    uv venv --python 3.13 scripts/local-model/.venv
    uv pip install --python scripts/local-model/.venv/bin/python mlx-lm huggingface_hub safetensors
    scripts/local-model/.venv/bin/hf download Qwen/Qwen3.5-9B --local-dir scripts/local-model/base
    scripts/local-model/.venv/bin/python scripts/local-model/merge.py <学習済みチェックポイントを展開したフォルダ>
    scripts/local-model/.venv/bin/mlx_lm.convert --hf-path scripts/local-model/merged --mlx-path scripts/local-model/mlx -q --q-bits 8
    scripts/local-model/serve.sh

LoRA の足し込みは W' = W + (lora_alpha / r) · B·A。torch を使わず、safetensors を MLX で直接読み書きする。
"""

import json
import shutil
import sys
from pathlib import Path

import mlx.core as mx

HERE = Path(__file__).parent
BASE = HERE / "base"
OUT = HERE / "merged"
PREFIX = "base_model.model."


def main(adapter_dir: Path) -> None:
    cfg = json.loads((adapter_dir / "adapter_config.json").read_text())
    if cfg.get("use_dora") or cfg.get("use_rslora"):
        sys.exit("DoRA / rsLoRA には対応していません")
    scale = cfg["lora_alpha"] / cfg["r"]

    lora = mx.load(str(adapter_dir / "adapter_model.safetensors"))
    deltas: dict[str, tuple[mx.array, mx.array]] = {}
    for key, a in lora.items():
        if key.endswith(".lora_A.weight"):
            name = key.removeprefix(PREFIX).removesuffix(".lora_A.weight") + ".weight"
            deltas[name] = (a, lora[key.replace(".lora_A.", ".lora_B.")])
    print(f"LoRA: {len(deltas)} 個の重みに足し込む（scale {scale}）")

    OUT.mkdir(exist_ok=True)
    index = json.loads((BASE / "model.safetensors.index.json").read_text())
    done = 0
    for shard in sorted(set(index["weight_map"].values())):
        weights = mx.load(str(BASE / shard))
        for name in list(weights):
            if name in deltas:
                a, b = deltas[name]
                w = weights[name]
                weights[name] = (w.astype(mx.float32) + scale * (b @ a)).astype(w.dtype)
                done += 1
        mx.save_safetensors(str(OUT / shard), weights, metadata={"format": "pt"})
        print("書き出し:", shard)
        del weights
    if done != len(deltas):
        missing = sorted(set(deltas) - {n for n in index["weight_map"]})
        sys.exit(f"足し込めたのは {done}/{len(deltas)} 個。元モデルに見つからない重み: {missing[:5]}")

    # 設定とトークナイザーは元モデルのもの、会話の書式は学習に使ったものを使う
    for f in BASE.iterdir():
        if f.is_file() and not f.name.endswith(".safetensors") and not f.name.startswith("."):
            shutil.copy(f, OUT / f.name)
    shutil.copy(adapter_dir / "chat_template.jinja", OUT / "chat_template.jinja")
    print(f"完了: {OUT}（{done} 個の重みを更新）")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    main(Path(sys.argv[1]))
