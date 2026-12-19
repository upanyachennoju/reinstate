"use client";
import { useEffect, useMemo, useState } from "react";
import { factQuestions, type FactAnswer } from "@/lib/case-facts";
import type { WorkspaceId } from "@/lib/workspace";

export function FactsPanel({ workspace, caseRef, actions, onSaved }: {
  workspace: WorkspaceId; caseRef: string; actions: string[]; onSaved?: (facts: FactAnswer[]) => void;
}) {
  const questions = useMemo(() => factQuestions(actions), [actions]);
  const [facts, setFacts] = useState<FactAnswer[]>(questions);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    let active = true;
    setFacts(questions); setLoaded(false); setMessage("");
    fetch("/api/case-facts?workspace_id=" + workspace + "&case_ref=" + encodeURIComponent(caseRef))
      .then(async (response) => {
        if (!response.ok) throw new Error();
        const data = await response.json();
        if (!active) return;
        const saved = new Map<string, FactAnswer>((data.facts as FactAnswer[]).map((fact) => [fact.id, fact]));
        const merged = questions.map((fact) => ({
          ...fact, answer: saved.get(fact.id)?.question === fact.question ? saved.get(fact.id)?.answer ?? "" : "",
        }));
        setFacts(merged); setLoaded(true); onSaved?.(merged);
      }).catch(() => { if (active) setMessage("Facts could not be loaded. Check the database connection."); });
    return () => { active = false; };
    // The question set changes when the draft changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workspace, caseRef, questions]);
  async function save() {
    setBusy(true); setMessage("");
    try {
      const response = await fetch("/api/case-facts", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ workspace_id: workspace, case_ref: caseRef, facts }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Could not save facts.");
      setLoaded(true); setMessage("Facts saved."); onSaved?.(facts);
    } catch (error) { setMessage(error instanceof Error ? error.message : "Could not save facts."); }
    finally { setBusy(false); }
  }
  return <section className="facts-panel">
    <h3>Confirm the facts</h3><p>Enter only what you can confirm. Leave unknown answers blank.</p>
    {facts.map((fact, index) => <label key={fact.id}>{fact.question}
      <textarea value={fact.answer} rows={2} onChange={(event) => {
        setFacts((prior) => prior.map((item, i) => i === index ? { ...item, answer: event.target.value } : item));
        setLoaded(false); setMessage("");
      }}/>
    </label>)}
    <button className="outline-btn" disabled={busy} onClick={() => void save()}>{busy ? "Saving…" : "Save facts"}</button>
    {message && <p role="status">{message}</p>}
  </section>;
}
