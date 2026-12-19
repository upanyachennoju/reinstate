import type { NextConfig } from "next";
const nextConfig: NextConfig = {
  serverExternalPackages: ["pdfjs-dist"],
  // Vercel expects the default .next output. Keep local builds separate from dev.
  ...(process.env.VERCEL
    ? {}
    : { distDir: process.env.NODE_ENV === "development" ? "artifacts/next-dev" : "artifacts/next-build" }),
};
export default nextConfig;
