"use client";
import { BrandLogo } from "@/components/brand-logo";
import { useEffect, useRef, useState } from "react";
import { OutcomeDates, outcomeDatesValid } from "@/components/outcome-dates";
import { sellerRecommendation } from "@/lib/seller-language";
import { WorkspaceSwitch } from "./workspace-switch";
import type { SellerRow } from "@/lib/repository";
import type { POA } from "@/lib/mock-data";
import { SellerForm } from "./seller-form";
import { FactsPanel } from "./facts-panel";
import { LetterPanel } from "./letter-panel";
import { DocumentChecklist } from "./document-checklist";
import type { FactAnswer } from "@/lib/case-facts";
import { suggestedDocuments, type DocumentCounts } from "@/lib/document-history";

type Case = {
  id: string; seller_id: string; notice_text: string; asin: string | null;
  product: string | null; violation_type: string; notice_date: string | null;
};
export function SandboxWorkspace() {
  const [factAnswers, setFactAnswers] = useState<FactAnswer[]>([]);
  const [recommendation, setRecommendation] = useState("");
  const [documentCounts, setDocumentCounts] = useState<DocumentCounts>({});
  const [rejected, setRejected] = useState(false);
  const [attempt, setAttempt] = useState(1);
  const [style, setStyle] = useState<"generic_template" | "structured_poa">("structured_poa");
  const [filedAt, setFiledAt] = useState("");
  const [decidedAt, setDecidedAt] = useState("");
  const submission = useRef<string | null>(null);
  const [cases, setCases] = useState<Case[]>([]);
  const [sellers, setSellers] = useState<SellerRow[]>([]);
  const [selected, setSelected] = useState("");
  const [poa, setPoa] = useState<POA | null>(null);
  const [message, setMessage] = useState("");
  const [reason, setReason] = useState("");
  const [evidence, setEvidence] = useState<string[]>([]);
  const [judge, setJudge] = useState(false);
  const [comparison, setComparison] = useState<{ off: POA; on: POA } | null>(null);
  const [comparing, setComparing] = useState(false);
  const [memory, setMemory] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const current = cases.find((item) => item.id === selected);
  const seller = sellers.find((item) => item.id === current?.seller_id);
  useEffect(() => {
    let active = true;
    fetch("/api/sandbox/cases?workspace_id=sandbox").then(async (response) => {
      const data = await response.json();
      if (!response.ok) throw new Error("Could not load Sandbox. Please try again.");
      if (!active) return;
      setCases(data.cases); setSellers(data.sellers);
      setSelected(new URLSearchParams(window.location.search).get("case") || "");
    }).catch((error) => { if (active) setMessage(error.message || "Could not load Sandbox."); });
    return () => { active = false; };
  }, []);

  async function draft() {
    if (!current || !seller) return;
    setBusy(true); setMessage(""); setPoa(null);
    try {
      const response = await fetch("/api/appeal", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ workspace_id: "sandbox", case_id: current.id, seller: seller.id, noticeText: current.notice_text, memory: true }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error("Could not draft the appeal. Please try again.");
      setPoa(data);
      setRecommendation(decodeURIComponent(response.headers.get("x-reinstate-strategy") ?? ""));
      try { setDocumentCounts(JSON.parse(decodeURIComponent(response.headers.get("x-reinstate-document-counts") ?? "%7B%7D"))); } catch { setDocumentCounts({}); }
    } catch (error) { setMessage(error instanceof Error ? error.message : "Could not draft the appeal."); }
    finally { setBusy(false); }
  }
  async function record(result: "reinstated" | "rejected") {
    if (!current || !seller || !poa) return;
    setBusy(true); setMessage("");
    try {
      submission.current ??= crypto.randomUUID();
      const response = await fetch("/api/outcome", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ workspace_id: "sandbox", case_id: current.id, seller: seller.id,
          asin: current.asin || "", violationType: current.violation_type, poa, result, reason,
          style, attachedEvidence: evidence, attempt, submission_id: submission.current,
          filed_at: filedAt || null, decided_at: decidedAt || null }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error("Could not record the outcome. Please try again.");
      submission.current = null;
      setMessage("Outcome recorded."); setReason(""); setEvidence([]); setMemory(data); setRejected(result === "rejected");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Could not record the outcome."); }
    finally { setBusy(false); }
  }
  async function compareDrafts() {
    if (!current || !seller) return;
    setComparing(true); setMessage(""); setComparison(null);
    try {
      async function request(memory: boolean) {
        const response = await fetch("/api/appeal", { method: "POST", headers: { "content-type": "application/json" },
          body: JSON.stringify({ workspace_id: "sandbox", case_id: current!.id, seller: seller!.id, noticeText: current!.notice_text, memory }) });
        const data = await response.json();
        if (!response.ok) throw new Error("Could not compare drafts. Please try again.");
        return data as POA;
      }
      const off = await request(false);
      const on = await request(true);
      setComparison({ off, on });
    } catch (error) { setMessage(error instanceof Error ? error.message : "Could not compare drafts."); }
    finally { setComparing(false); }
  }
  async function loadMemory() {
    if (!seller) return;
    try {
      const response = await fetch("/api/memory?workspace_id=sandbox&seller=" + encodeURIComponent(seller.id));
      const data = await response.json();
      if (!response.ok) throw new Error("Could not load technical details.");
      setMemory(data);
    } catch (error) { setMessage(error instanceof Error ? error.message : "Could not load memory."); }
  }
  function selectCase(id: string) { setSelected(id); setPoa(null); setMemory(null); setComparison(null); setEvidence([]); setReason(""); setMessage(""); setFactAnswers([]); setRecommendation(""); setRejected(false); setAttempt(1); setFiledAt(""); setDecidedAt(""); submission.current = null; }
  return <main className="intake-page">
    <header className="sandbox-header"><a className="landing-brand" href="/"><BrandLogo/></a><nav><label className="judge-toggle"><input type="checkbox" checked={judge} onChange={(event) => { setJudge(event.target.checked); if (event.target.checked) void loadMemory(); else setComparison(null); }}/> Judge view</label><WorkspaceSwitch workspace="sandbox"/><a href="/results?workspace_id=sandbox">My results</a></nav></header>
    <p className="dialog-note">Demo build: shared sandbox, don't upload real account data.</p>
    <h1>Sandbox</h1>
    <p>Try a suspension appeal with synthetic data.</p>
    <a className="submit-btn" href="/sandbox/new-suspension">New suspension</a>
    {message && <p role="status">{message}</p>}
    <section><h2>Sellers</h2>
      {sellers.length ? sellers.map((item) => <p key={item.id}>{item.name} · {item.category}</p>) : <p>No sellers yet.</p>}
      <details><summary>Create a seller</summary><SellerForm onCreated={(item) => setSellers((prior) => [...prior, item])}/></details>
    </section>
    <section><h2>Suspensions</h2>
      {cases.length ? <ul>{cases.map((item) => <li key={item.id}>
        <button className="outline-btn" onClick={() => selectCase(item.id)}>{item.product || item.asin || "Suspension"} · {sellers.find((s) => s.id === item.seller_id)?.name}</button>
      </li>)}</ul> : <p>No suspensions yet.</p>}
    </section>
    {current && seller && <section>
      <h2>Appeal for {seller.name}</h2><p>{current.notice_text}</p>
      <button className="outline-btn" disabled={busy} onClick={() => void draft()}>{poa ? "Regenerate draft" : "Draft appeal"}</button>
      {poa && <>
        <section><h3>Our recommendation</h3><p>{sellerRecommendation(recommendation)}</p></section>
        <h3>Root cause</h3><textarea value={poa.root_cause} onChange={(event) => setPoa({ ...poa, root_cause: event.target.value })}/>
        {(["corrective_actions", "preventive_measures"] as const).map((key) => <div key={key}>
          <h3>{key === "corrective_actions" ? "Corrective actions" : "Preventive measures"}</h3>
          {poa[key].map((item, index) => <textarea key={index} value={item} onChange={(event) => {
            const values = [...poa[key]]; values[index] = event.target.value; setPoa({ ...poa, [key]: values });
          }}/>)}
        </div>)}
        <h3>Evidence to consider</h3><p>{poa.evidence_checklist.map((item) => item.replace(/_/g, " ")).join(", ")}</p>
        <FactsPanel key={current.id} workspace="sandbox" caseRef={current.id} actions={poa.corrective_actions} onSaved={setFactAnswers}/>
        <div className="letter-workspace">
          <LetterPanel key={current.id} workspace="sandbox" caseRef={current.id} seller={seller.id} draft={poa} facts={factAnswers} documents={evidence}
            rejected={rejected} noticeText={current.notice_text} onDraft={setPoa} onAttemptChange={setAttempt} onRejectedChange={setRejected}/>
          <DocumentChecklist available={seller.evidenceOnFile} recommended={suggestedDocuments(poa.violation_type, poa.evidence_checklist)} selected={evidence} onChange={setEvidence} counts={documentCounts}/>
        </div>
        <h3>Record outcome</h3><label>Reason<textarea value={reason} onChange={(event) => setReason(event.target.value)}/></label>
        <label>What was sent<select value={style} onChange={(event) => setStyle(event.target.value as typeof style)}>
          <option value="generic_template">Generic template</option><option value="structured_poa">Structured plan</option>
        </select></label>
        <OutcomeDates filedAt={filedAt} decidedAt={decidedAt} onFiledChange={setFiledAt} onDecidedChange={setDecidedAt}/>
        <button className="outline-btn" disabled={busy || !outcomeDatesValid(filedAt, decidedAt)} onClick={() => void record("rejected")}>Rejected</button>{" "}
        <button className="submit-btn" disabled={busy || !outcomeDatesValid(filedAt, decidedAt)} onClick={() => void record("reinstated")}>Reinstated</button>
      </>}
      {judge && <section className="judge-panel"><h3>Technical details</h3><button className="outline-btn" onClick={() => void loadMemory()}>Refresh memory</button>{" "}<button className="outline-btn" disabled={comparing} onClick={() => void compareDrafts()}>Compare memory OFF / ON</button><p>Banks: sandbox-seller-{seller.slug}, sandbox-lessons</p><pre>{JSON.stringify({ memory, citations: poa?.citations }, null, 2)}</pre>{comparison && <div className="compare-grid">{(["off", "on"] as const).map((mode) => <div className="compare-column" key={mode}><h4>Memory {mode.toUpperCase()}</h4><p>{comparison[mode].root_cause}</p><ul>{comparison[mode].corrective_actions.map((item, i) => <li key={i}>{item}</li>)}</ul></div>)}</div>}</section>}
    </section>}
  </main>;
}
