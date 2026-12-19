"use client";
import { useState } from "react";
import type { ParsedSuspension } from "@/lib/suspension-parser";

export function SuspensionIntake() {
  const [text, setText] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [parsed, setParsed] = useState<ParsedSuspension | null>(null);
  async function parseNotice() {
    setBusy(true);
    try {
      const response = await fetch("/api/intake/parse", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ workspace_id: "sandbox", text }),
      });
      const data = await response.json();
      if (!response.ok || data.unreadable) throw new Error("Unreadable");
      setParsed(data);
      setMessage("");
    } catch {
      setParsed(null);
      setMessage("We couldn't read this, fill in these fields by hand.");
    } finally { setBusy(false); }
  }
  async function readFile() {
    if (!file) return;
    if (file.size > 2 * 1024 * 1024 || !/\.(txt|eml|pdf)$/i.test(file.name)) {
      setMessage("Choose a .txt, .eml or text PDF up to 2 MB, or paste the notice below.");
      return;
    }
    setBusy(true);
    try {
      const form = new FormData();
      form.set("workspace_id", "sandbox");
      form.set("file", file);
      const response = await fetch("/api/intake/extract", { method: "POST", body: form });
      const data = await response.json();
      if (!response.ok || !data.text) throw new Error("Unreadable");
      setText(data.text);
      setParsed(null);
      setMessage("Text extracted. Review it below.");
    } catch {
      setMessage("We couldn't read this, fill in these fields by pasting the notice below.");
    } finally { setBusy(false); }
  }
  return <main className="intake-page">
    <a href="/?workspace=sandbox">← Sandbox</a>
    <p className="dialog-note">Demo build: shared sandbox, don't upload real account data.</p>
    <h1>New suspension</h1>
    <label>Notice file <input type="file" accept=".txt,.eml,.pdf" onChange={(event) => { setFile(event.target.files?.[0] || null); setMessage(""); }}/></label>
    <button className="outline-btn" disabled={!file || busy} onClick={() => void readFile()}>{busy ? "Reading…" : "Read file"}</button>
    <p>Text files, email or text PDF. Maximum 2 MB. Images are not supported.</p>
    {message && <p role="status">{message}</p>}
    <label>Notice text <textarea value={text} onChange={(event) => { setText(event.target.value); setParsed(null); }} rows={12} placeholder="Paste the suspension notice"/></label>
    <button className="outline-btn" disabled={!text.trim() || busy} onClick={() => void parseNotice()}>Review fields</button>
    {parsed && <dl>{Object.entries(parsed).map(([key, item]) => <div key={key}><dt>{key}</dt><dd>{String(item.value ?? "Not found")} · {item.note}</dd></div>)}</dl>}
  </main>;
}
