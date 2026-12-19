import type { Metadata } from "next";
import "./globals.css";
import "./sandbox.css";
export const metadata: Metadata = { title: "Reinstate — Appeal workspace", description: "Synthetic appeal drafting demo" };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) { return <html lang="en"><body>{children}</body></html>; }
