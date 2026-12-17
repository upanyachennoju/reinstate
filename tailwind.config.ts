import type { Config } from "tailwindcss";
const config: Config = { content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"], theme: { extend: { colors: { ink: "#18221d", muted: "#737b75", canvas: "#f4f5f1", line: "#e7e9e4", forest: "#246b4a" } } }, plugins: [] };
export default config;
