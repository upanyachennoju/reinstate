"use client";
import { useEffect, useState } from "react";
import type { FactAnswer } from "@/lib/case-facts";
import type { POA } from "@/lib/mock-data";
import type { WorkspaceId } from "@/lib/workspace";
import { hasLetterBlanks } from "@/lib/letter";

export function LetterPanel({ workspace, caseRef, seller, draft, facts, documents }: {
  workspace: WorkspaceId; caseRef: string; seller: string; draft: POA; facts: FactAnswer[]; documents: string[];
}) {
  const [body, setBody] = useState("");
  const [id, setId] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let active = true;
    setBody(""); setId(""); setMessage("");
    fetch("/api/letter?workspace_id=" + workspace + "&case_ref=" + encodeURIComponent(caseRef) + "&seller=" + encodeURIComponent(seller))
      .then(async (response) => {
        if (!response.ok) throw new Error();
        const data = await response.json();
        if (active && data.letter) { setBody(data.letter.body); setId(data.letter.id); }
      }).catch(() => { if (active) setMessage("Saved letters could not be loaded."); });
    return () => { active = false; };
  }, [workspace, caseRef, seller]);
  async function generate() {
    setBusy(true); setMessage("");
    try {
      const response = await fetch("/api/letter", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ workspace_id: workspace, case_ref: caseRef, seller, draft, facts, attempt: 1, attached_documents: documents }),
      });
      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.message || "Could not generate the letter.");
      }
      setBody(await response.text()); setId(response.headers.get("x-letter-id") || "");
      setMessage("Letter generated. Review and complete any blanks.");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Could not generate the letter."); }
    finally { setBusy(false); }
  }
  async function save() {
    if (!id || !body.trim()) return false;
    const response = await fetch("/api/letter", {
      method: "PUT", headers: { "content-type": "application/json" },
      body: JSON.stringify({ workspace_id: workspace, case_ref: caseRef, seller, id, body }),
    });
    if (!response.ok) throw new Error("Could not save the letter.");
    return true;
  }
  async function exportLetter(kind: "copy" | "download" | "save") {
    setBusy(true); setMessage("");
    try {
      if (!await save()) return;
      if (kind === "copy") {
        await navigator.clipboard.writeText(body);
        setMessage("Letter copied.");
      } else if (kind === "download") {
        const url = URL.createObjectURL(new Blob([body], { type: "text/plain;charset=utf-8" }));
        const link = document.createElement("a"); link.href = url; link.download = "appeal-letter.txt"; link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        setMessage("Letter downloaded.");
      } else setMessage("Letter saved.");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Could not export the letter."); }
    finally { setBusy(false); }
  }
  const blanks = hasLetterBlanks(body);
  return <section className="letter-panel">
    <h3>Plan of Action letter</h3>
    <button className="outline-btn" disabled={busy || !facts.length} onClick={() => void generate()}>{body ? "Generate again" : "Generate letter"}</button>
    {id && <>
      <label>Editable letter<textarea rows={18} value={body} onChange={(event) => setBody(event.target.value)}/></label>
      <p>You submit this to Amazon yourself.</p>
      {blanks && <p role="status">Complete every bracketed blank before copying or downloading.</p>}
      <button className="outline-btn" disabled={busy || !body.trim()} onClick={() => void exportLetter("save")}>Save letter</button>{" "}
      <button className="outline-btn" disabled={busy || blanks || !body.trim()} onClick={() => void exportLetter("copy")}>Copy</button>{" "}
      <button className="outline-btn" disabled={busy || blanks || !body.trim()} onClick={() => void exportLetter("download")}>Download .txt</button>
    </>}
    {message && <p role="status">{message}</p>}
  </section>;
}
