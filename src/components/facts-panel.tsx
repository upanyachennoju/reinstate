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
        const saved = data.facts as FactAnswer[];
        const merged = questions.map((fact) => {
          // Older drafts used action indices for repeated topic questions.
          const answers = [...new Set(saved
            .filter((item) => item.question === fact.question && item.answer.trim())
            .map((item) => item.answer.trim()))];
          return { ...fact, answer: answers.join("\n") };
        });
        setFacts(merged); setLoaded(true); onSaved?.(merged);
      }).catch(() => { if (active) setMessage("Could not load saved facts. Please try again."); });
    return () => { active = false; };
    // The question set changes when the draft changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workspace, caseRef, questions]);
  async function save() {
    if (facts.some((fact) => fact.answer.length > 2000)) {
      setMessage("Please shorten answers to 2,000 characters before saving.");
      return;
    }
    setBusy(true); setMessage("");
    try {
      const response = await fetch("/api/case-facts", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ workspace_id: workspace, case_ref: caseRef, facts }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Could not save facts.");
      setLoaded(true);
      setMessage(data.memorySynced === false
        ? "Facts saved. Memory sync is unavailable; save again to retry syncing."
        : "Facts saved.");
      onSaved?.(facts);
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
