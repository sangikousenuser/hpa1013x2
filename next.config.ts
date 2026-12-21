import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: [],
  // 同じ Wi-Fi の iPhone から http://<Mac の IP>:3000 で開いて試せるようにする（開発時だけ効く）
  allowedDevOrigins: ["192.168.*.*", "10.*.*.*", "*.local"],
};

export default nextConfig;
