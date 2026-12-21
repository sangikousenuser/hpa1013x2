#!/bin/sh
# PWA のアイコンを作る（ImageMagick が必要）。空のグラデーションの上に design/app-icon.svg を重ねる
set -e
cd "$(dirname "$0")/.."
FONT="/System/Library/Fonts/Supplemental/Arial Rounded Bold.ttf"
TMP="$(mktemp -d)"
magick -size 512x512 gradient:'#2f6fd0-#9cc7f0' \( -size 512x512 gradient:'#9cc7f0-#ffd2a6' \) -append -resize 512x512! "$TMP/sky.png"
magick "$TMP/sky.png" \( -size 512x512 radial-gradient:'rgba(255,251,230,0.45)-rgba(255,251,230,0)' -resize 70% \) -geometry +230+-60 -composite "$TMP/sky.png"
magick -font "$FONT" -background none -density 300 design/app-icon.svg -resize 512x512 "$TMP/fg.png"
magick "$TMP/sky.png" "$TMP/fg.png" -composite "$TMP/icon.png"
magick "$TMP/icon.png" -resize 512x512 public/icon-512.png
magick "$TMP/icon.png" -resize 192x192 public/icon-192.png
magick "$TMP/icon.png" -resize 180x180 public/apple-touch-icon.png
magick "$TMP/icon.png" -resize 64x64 app/icon.png
rm -rf "$TMP"
