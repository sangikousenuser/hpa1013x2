#!/bin/sh
# 学習済みモデル（merge.py → mlx_lm.convert で作った mlx/）を OpenAI 互換のサーバーで動かす。
# アプリ側は .env.local に HAIR_MODEL_URL=http://127.0.0.1:8088/v1 を書くと、これを最初に使う。
cd "$(dirname "$0")"
exec .venv/bin/mlx_lm.server --model mlx --host 127.0.0.1 --port "${PORT:-8088}" \
  --chat-template-args '{"enable_thinking":false}' "$@"
