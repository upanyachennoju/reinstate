import type { Metadata } from "next";
import "./globals.css";
import "./sandbox.css";
import "./presentation.css";
export const metadata: Metadata = { title: "Reinstate | Seller appeals", description: "Draft and review Amazon seller appeals using confirmed facts and past outcomes." };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) { return <html lang="en"><body>{children}</body></html>; }
