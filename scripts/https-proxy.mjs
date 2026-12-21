// iPhone でカメラを使うには https が要る（http ではブラウザがカメラを許可しない）。
// 開発サーバー（http://localhost:3000）の前に、自己署名証明書の https の入り口を置く。
//
//   npm run dev        … 別のターミナルで
//   npm run phone      … https://<Mac の IP>:3443 を iPhone で開く（最初に警告が出るので「詳細を表示 → このWebサイトを閲覧」）
//
// 証明書は scripts/cert に openssl で作る（README 参照）。

import { readFileSync } from "node:fs";
import http from "node:http";
import https from "node:https";
import net from "node:net";
import os from "node:os";

const TARGET_PORT = Number(process.env.TARGET_PORT ?? 3000);
const PORT = Number(process.env.PORT ?? 3443);
const dir = new URL("./cert/", import.meta.url);

const server = https.createServer({ key: readFileSync(new URL("key.pem", dir)), cert: readFileSync(new URL("cert.pem", dir)) }, (req, res) => {
  const upstream = http.request({ host: "127.0.0.1", port: TARGET_PORT, method: req.method, path: req.url, headers: req.headers }, (up) => {
    res.writeHead(up.statusCode ?? 502, up.headers);
    up.pipe(res);
  });
  upstream.on("error", () => {
    res.writeHead(502, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("開発サーバー（npm run dev）が動いていません");
  });
  req.pipe(upstream);
});

// 開発サーバーの自動更新（WebSocket）もそのまま通す
server.on("upgrade", (req, socket, head) => {
  const up = net.connect(TARGET_PORT, "127.0.0.1", () => {
    const headers = Object.entries(req.headers).map(([k, v]) => `${k}: ${v}`).join("\r\n");
    up.write(`${req.method} ${req.url} HTTP/1.1\r\n${headers}\r\n\r\n`);
    up.write(head);
    socket.pipe(up).pipe(socket);
  });
  up.on("error", () => socket.destroy());
  socket.on("error", () => up.destroy());
});

server.listen(PORT, "0.0.0.0", () => {
  const ips = Object.values(os.networkInterfaces()).flat().filter((i) => i && i.family === "IPv4" && !i.internal).map((i) => i.address);
  for (const ip of ips) console.log(`iPhone で開く: https://${ip}:${PORT}`);
});
