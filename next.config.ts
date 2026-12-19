import type { NextConfig } from "next";
const nextConfig: NextConfig = {
  serverExternalPackages: ["pdfjs-dist"],
  // Keep `next build` from replacing manifests used by a running dev server.
  distDir: process.env.NODE_ENV === "development" ? "artifacts/next-dev" : "artifacts/next-build",
};
export default nextConfig;
