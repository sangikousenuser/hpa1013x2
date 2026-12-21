// MediaPipe の WASM を public/ に写して、アプリ自身から配る（CDN の版ずれを避ける）
import { cpSync, existsSync } from "node:fs";

const from = new URL("../node_modules/@mediapipe/tasks-vision/wasm/", import.meta.url);
const to = new URL("../public/mediapipe/", import.meta.url);
if (existsSync(from)) cpSync(from, to, { recursive: true });
