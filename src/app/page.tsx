"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { Activity, ArrowLeft, ArrowRight, BookOpen, Check, ChevronDown, CircleHelp, Clock3, Copy, FileCheck2, FileText, Inbox, Layers3, Lightbulb, Menu, MessageSquareText, MoreHorizontal, Search, Send, ShieldCheck, Sparkles, ThumbsDown, ThumbsUp, X } from "lucide-react";
import { notices, sellers, type POA, baseMemory } from "@/lib/mock-data";
import { Switch } from "@/components/ui/switch";
import { MarkdownContent } from "@/components/ui/markdown-content";
import "./memory.css";

const draftCache = new Map<string, Promise<{ poa: POA; why: DraftWhy }>>();

type Observation = { id: string; bank: string; belief: string; evidence_count: number };
type HistoryStep = { date: string; olderBelief: string; newerBelief: string; evidenceCount: number | null; evidence: string[] };
type MemoryData = { consolidating?: boolean; seller?: string; observations: Observation[]; mental_model: string; recent_items: string[] };
type DraftWhy = { priorOutcomes: number; rejections: number; reinstatements: number; citedMemories: number; memoryUsed: boolean; strategy: string; evidenceSupport: Record<string, string>; escalation: string };
type DraftComparison = { sellerId: string; noticeId: string; off: { poa: POA; why: DraftWhy }; on: { poa: POA; why: DraftWhy } };

function ObservationRow({ observation }: { observation: Observation }) {
  const [history, setHistory] = useState<HistoryStep[] | null>(null);
  const [supportingFactsOnly, setSupportingFactsOnly] = useState(false);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function loadHistory() {
    if (history !== null || loading) return;
    setLoading(true); setBusy(false); setError("");
    try {
      const response = await fetch(`/api/memory/history?bank=${encodeURIComponent(observation.bank)}&memoryId=${encodeURIComponent(observation.id)}`);
      const data = await response.json();
      if (!response.ok) {
        if (response.status === 429) { setBusy(true); return; }
        throw new Error(data.error || "Could not load observation history.");
      }
      setHistory(data.history as HistoryStep[]);
      setSupportingFactsOnly(Boolean(data.supportingFactsOnly));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load observation history.");
    } finally { setLoading(false); }
  }
  return <div className="observation"><p>{observation.belief}</p><div className="evidence-count"><span className="evidence-mark"><FileCheck2 size={12}/></span>{observation.evidence_count} supporting facts · {observation.bank}</div><details onToggle={(event) => { if (event.currentTarget.open) void loadHistory(); }}><summary>History</summary><div className="history">{loading ? <div>Loading observation history…</div> : busy ? <div className="memory-busy">Memory is busy, retrying. <button onClick={() => { setBusy(false); void loadHistory(); }}>Try again</button></div> : error ? <div className="memory-error">{error}<button onClick={() => void loadHistory()}>Try again</button></div> : history?.length ? <>{supportingFactsOnly && <div className="history-note">Earlier synchronous records have no timeline; these are the supporting facts currently attached to this observation.</div>}{history.map((step, i) => <article className="history-step" key={`${step.date}:${i}`}><span className="history-marker"/><div>{step.date && <time>{new Date(step.date).toLocaleString()}</time>}{step.olderBelief && <p><b>Older belief</b>{step.olderBelief}</p>}{step.newerBelief && step.newerBelief !== step.olderBelief && <p><b>Newer belief</b>{step.newerBelief}</p>}{step.evidenceCount !== null && <small>{step.evidenceCount} supporting {step.evidenceCount === 1 ? "fact" : "facts"}</small>}{step.evidence.length > 0 && <ul>{step.evidence.map((fact, index) => <li key={index}>{fact}</li>)}</ul>}</div></article>)}</> : history ? <div>No history or supporting facts are available for this observation.</div> : null}</div></details></div>;
}

function ComparisonColumn({ title, poa, why }: { title: string; poa: POA; why: DraftWhy }) {
  return <section className="compare-column"><header><div><span className="eyebrow">{title}</span><span className="compare-count">{why.citedMemories} cited memories</span></div></header><div className="compare-body"><h4>Root cause</h4><p>{poa.root_cause}</p><h4>Corrective actions</h4><ul>{poa.corrective_actions.map((item, index) => <li key={index}>{item}</li>)}</ul><h4>Preventive measures</h4><ul>{poa.preventive_measures.map((item, index) => <li key={index}>{item}</li>)}</ul><h4>Evidence checklist</h4><ul>{poa.evidence_checklist.map((item, index) => <li key={index}>{item}{why.evidenceSupport[item] && <small className="evidence-strength">{why.evidenceSupport[item]}</small>}</li>)}</ul><div className="compare-citations">{poa.citations.map((citation) => <span key={citation.memory_id} title={`${citation.bank}: ${citation.fact}`}>{citation.memory_id}</span>)}</div></div></section>;
}

export default function Home() {
  const [sellerId, setSellerId] = useState(sellers[0].id), [noticeId, setNoticeId] = useState(notices[0].id), [memoryOn, setMemoryOn] = useState(true);
  const [poa, setPoa] = useState<POA | null>(null), [loading, setLoading] = useState(false), [draftError, setDraftError] = useState(""), [reason, setReason] = useState(""), [memory, setMemory] = useState<MemoryData>(baseMemory), [memoryError, setMemoryError] = useState(""), [showMemory, setShowMemory] = useState(true), [search, setSearch] = useState("");
  const [showHelp, setShowHelp] = useState(false), [showReview, setShowReview] = useState(false), [noticeExpanded, setNoticeExpanded] = useState(false), [copyState, setCopyState] = useState(""), [outcomeSaving, setOutcomeSaving] = useState(false), [outcomeSaved, setOutcomeSaved] = useState("");
  const [draftWhy, setDraftWhy] = useState<DraftWhy | null>(null), [comparison, setComparison] = useState<DraftComparison | null>(null), [comparing, setComparing] = useState(false), [compareError, setCompareError] = useState("");
  const [outcomeStyle, setOutcomeStyle] = useState<"generic_template" | "structured_poa">("structured_poa"), [attachedEvidence, setAttachedEvidence] = useState<string[]>([]);
  const [modelStatus, setModelStatus] = useState("");
  const generateAfter = useRef(0);
  const generateTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const draftSequence = useRef(0);
  const searchInput = useRef<HTMLInputElement>(null);
  const sellerPickerRef = useRef<HTMLSelectElement>(null);
  const lastAutomaticDraftKey = useRef("");
  const selectedSeller = sellers.find((s) => s.id === sellerId)!;
  const selectedNotice = notices.find((n) => n.id === noticeId)!;
  const filteredNotices = useMemo(() => notices.filter((n) => n.seller === sellerId && `${n.title} ${n.asin}`.toLowerCase().includes(search.toLowerCase())), [sellerId, search]);
  const navigateNotice = (offset: number) => { const index = filteredNotices.findIndex((n) => n.id === noticeId); const next = filteredNotices[index + offset]; if (next) setNoticeId(next.id); };
  useEffect(() => { const onKeyDown = (event: KeyboardEvent) => { if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") { event.preventDefault(); searchInput.current?.focus(); } if (event.key === "Escape") { setShowHelp(false); setShowReview(false); } }; window.addEventListener("keydown", onKeyDown); return () => window.removeEventListener("keydown", onKeyDown); }, []);
  useEffect(() => { if (!filteredNotices.some((n) => n.id === noticeId)) setNoticeId(filteredNotices[0]?.id ?? notices[0].id); }, [filteredNotices, noticeId]);
  async function requestDraft(memoryValue: boolean, seller = sellerId, notice = selectedNotice) {
    const key = JSON.stringify([seller, notice.id, memoryValue]);
    const cached = draftCache.get(key);
    if (cached) return cached;
    const promise = (async () => {
    const id = crypto.randomUUID();
    const timer = window.setInterval(() => {
      void fetch(`/api/appeal?status=${id}`, { cache: "no-store" }).then(r => r.json()).then(data => setModelStatus(data.status || "")).catch(() => {});
    }, 1000);
    try {
    const response = await fetch("/api/appeal", { method: "POST", headers: { "content-type": "application/json", "x-draft-request-id": id }, body: JSON.stringify({ seller, noticeText: `${notice.asin} ${notice.text}`, memory: memoryValue }) });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Could not draft the Plan of Action.");
    const draftPoa = data as POA;
    let evidenceSupport: Record<string, string> = {};
    try { evidenceSupport = JSON.parse(decodeURIComponent(response.headers.get("x-reinstate-evidence-support") ?? "%7B%7D")); } catch {}
    return { poa: draftPoa, why: {
      priorOutcomes: Number(response.headers.get("x-reinstate-prior-outcomes") ?? 0),
      rejections: Number(response.headers.get("x-reinstate-rejections") ?? 0),
      reinstatements: Number(response.headers.get("x-reinstate-reinstatements") ?? 0),
      citedMemories: draftPoa.citations.length,
      memoryUsed: memoryValue,
      strategy: decodeURIComponent(response.headers.get("x-reinstate-strategy") ?? ""),
      evidenceSupport,
      escalation: decodeURIComponent(response.headers.get("x-reinstate-escalation") ?? ""),
    } satisfies DraftWhy };
    } finally { window.clearInterval(timer); setModelStatus(""); }
    })();
    draftCache.set(key, promise);
    try { return await promise; } catch (error) { draftCache.delete(key); throw error; }
  }
  async function draft(memoryValue = memoryOn) {
    const sequence = ++draftSequence.current;
    setLoading(true); setDraftError(""); setModelStatus("");
    try {
      const result = await requestDraft(memoryValue);
      if (sequence === draftSequence.current) { setPoa(result.poa); setDraftWhy(result.why); }
    } catch (error) {
      if (sequence === draftSequence.current) setDraftError(error instanceof Error ? error.message : "Could not draft the Plan of Action.");
    } finally { if (sequence === draftSequence.current) setLoading(false); }
  }
  function regenerate() {
    if (Date.now() < generateAfter.current || loading) return;
    if (generateTimer.current) clearTimeout(generateTimer.current);
    generateAfter.current = Date.now() + 3000;
    const key = JSON.stringify([sellerId, selectedNotice.id, memoryOn]);
    generateTimer.current = setTimeout(() => {
      draftCache.delete(key);
      void draft();
    }, 3000);
  }
  useEffect(() => () => { if (generateTimer.current) clearTimeout(generateTimer.current); }, [sellerId, noticeId, memoryOn]);
  async function compareDrafts() {
    const seller = sellerId;
    const notice = selectedNotice;
    setComparing(true); setCompareError(""); setComparison(null);
    try {
      const off = await requestDraft(false, seller, notice);
      const on = await requestDraft(true, seller, notice);
      setComparison({ sellerId: seller, noticeId: notice.id, off, on });
    } catch (error) { setCompareError(error instanceof Error ? error.message : "Could not compare drafts."); }
    finally { setComparing(false); }
  }
  function updateDraftText(field: "root_cause" | "corrective_actions" | "preventive_measures", index: number | null, value: string) {
    setPoa((current) => {
      if (!current) return current;
      if (field === "root_cause") return { ...current, root_cause: value };
      const items = [...current[field]];
      if (index !== null) items[index] = value;
      return { ...current, [field]: items };
    });
  }
  function openSellerPicker() {
    const picker = sellerPickerRef.current;
    if (!picker) return;
    try {
      if (typeof picker.showPicker === "function") picker.showPicker();
      else { picker.focus(); picker.click(); }
    } catch {
      picker.focus();
      picker.click();
    }
  }
  async function refreshMemory() { try { const response = await fetch(`/api/memory?seller=${encodeURIComponent(sellerId)}`, { cache: "no-store" }); const data = await response.json(); if (!response.ok) { if (response.status === 429) { setMemoryError("Memory is busy, retrying. Please try again in a moment."); return null; } throw new Error(data.error || "Could not load Hindsight memory."); } setMemory(data); setMemoryError(""); return data as MemoryData; } catch (error) { setMemoryError(error instanceof Error ? error.message : "Could not load Hindsight memory."); return null; } }
  async function pollMemory(startedAt = Date.now()) { if (Date.now() - startedAt >= 60_000) return; await new Promise((resolve) => setTimeout(resolve, 5000)); const data = await refreshMemory(); if (data?.consolidating && Date.now() - startedAt < 60_000) await pollMemory(startedAt); }
  useEffect(() => { void refreshMemory(); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sellerId]);
  useEffect(() => { const requestKey = `${sellerId}:${noticeId}:${memoryOn}`; if (lastAutomaticDraftKey.current === requestKey) return; lastAutomaticDraftKey.current = requestKey; void draft(memoryOn); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sellerId, noticeId, memoryOn]);
  async function copyDraft() { if (!poa) return; const text = [`Root cause\n${poa.root_cause}`, `Corrective actions\n${poa.corrective_actions.map((x) => `• ${x}`).join("\n")}`, `Preventive measures\n${poa.preventive_measures.map((x) => `• ${x}`).join("\n")}`, `Evidence checklist\n${poa.evidence_checklist.map((x) => `☐ ${x}`).join("\n")}`].join("\n\n"); try { await navigator.clipboard.writeText(text); setCopyState("Copied"); setTimeout(() => setCopyState(""), 1800); } catch { setCopyState("Copy unavailable"); setTimeout(() => setCopyState(""), 1800); } }
  async function recordOutcome(result: "reinstated" | "rejected") { if (!poa || outcomeSaving) return; setOutcomeSaving(true); setOutcomeSaved(""); try { const response = await fetch("/api/outcome", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ seller: sellerId, asin: selectedNotice.asin, violationType: poa.violation_type, poa, result, reason, style: outcomeStyle, attachedEvidence }) }); const data = await response.json(); if (!response.ok) { setMemoryError(response.status === 429 ? "Memory is busy, retrying. Please try again in a moment." : data.error || "Could not record outcome."); return; } setMemory((prior) => ({ ...prior, observations: data.observations, consolidating: true })); void pollMemory(); setReason(""); setOutcomeSaved(result === "rejected" ? "Rejection recorded in demo memory." : "Reinstatement recorded in demo memory."); } catch { setMemoryError("Could not record outcome. Please try again."); } finally { setOutcomeSaving(false); } }
  return <main className="min-h-screen bg-[#f7f8f6] text-ink">
    <header className="topbar"><div className="brand"><div className="brand-mark"><Layers3 size={17}/></div><span>reinstate</span><span className="workspace-pill">WORKSPACE</span></div><div className="top-actions"><button className="icon-button" title="About this demo" aria-label="About this demo" onClick={() => setShowHelp(true)}><CircleHelp size={17}/></button><div className="avatar" title={selectedSeller.name}>{selectedSeller.initials}</div></div></header>
    <div className="app-shell"><aside className="rail"><button className="rail-item active" title="Inbox" aria-label="Inbox" onClick={() => setSearch("")}><Inbox size={19}/></button><button className="rail-item" onClick={() => setShowMemory((v) => !v)} title="Toggle memory panel" aria-label="Toggle memory panel"><Activity size={19}/></button><div className="rail-bottom"><button className="rail-item" title="Demo guide" aria-label="Demo guide" onClick={() => setShowHelp(true)}><Menu size={19}/></button></div></aside>
      <section className="inbox-pane"><div className="pane-heading"><div><div className="eyebrow">WORKSPACE</div><h1>Appeals</h1></div><button className="square-btn" title="Clear search" aria-label="Clear search" onClick={() => setSearch("")}><X size={16}/></button></div><div className="select-wrap"><span className={`seller-avatar ${selectedSeller.color}`}>{selectedSeller.initials}</span><select ref={sellerPickerRef} aria-label="Select seller" value={sellerId} onChange={(e) => { setSellerId(e.target.value); setAttachedEvidence([]); }}>{sellers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select><button type="button" className="seller-picker-trigger" aria-label="Open seller list" title="Choose seller" onClick={openSellerPicker}><ChevronDown size={15}/></button></div><div className="inbox-subhead"><span>INBOX <span className="count">{filteredNotices.length}</span></span><button className="text-action" title="Show all notices" onClick={() => setSearch("")}>Clear filter</button></div><div className="search-wrap"><Search size={15}/><input ref={searchInput} value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search appeals"/><kbd>⌘ K</kbd></div><div className="notice-list">{filteredNotices.map((n) => <button className={`notice-row ${n.id === noticeId ? "selected" : ""}`} onClick={() => setNoticeId(n.id)} key={n.id}><div className="notice-top"><span className="notice-title">{n.title}</span><span className="notice-date">{n.date}</span></div><div className="notice-preview">Amazon · {n.asin}</div><div className="notice-tags"><span className="tag">{n.type === "inauthentic" ? "Authenticity" : n.type === "used_as_new" ? "Item condition" : "IP complaint"}</span><span className="status-dot"/>Needs appeal</div></button>)}</div><div className="inbox-footer"><span className="green-dot"/> All data is synthetic</div></section>
      <section className="main-pane"><div className="breadcrumb"><span>Appeals</span><span className="slash">/</span><span>{selectedSeller.name}</span><span className="slash">/</span><span className="current">{selectedNotice.title}</span><div className="crumb-right"><button className="icon-button" title="Previous notice" aria-label="Previous notice" disabled={filteredNotices.findIndex((n) => n.id === noticeId) <= 0} onClick={() => navigateNotice(-1)}><ArrowLeft size={16}/></button><button className="icon-button" title="Next notice" aria-label="Next notice" disabled={filteredNotices.findIndex((n) => n.id === noticeId) >= filteredNotices.length - 1} onClick={() => navigateNotice(1)}><ArrowRight size={16}/></button></div></div>
        <div className="content-layout"><article className="editor"><div className="page-title-row"><div><div className="eyebrow">PLAN OF ACTION <span className="synthetic-label">SYNTHETIC</span></div><h2>Appeal draft</h2><p className="subcopy">Review and edit your response before submitting to Amazon.</p></div><div className="draft-actions"><button className="outline-btn" disabled={comparing} onClick={() => { if (comparison?.sellerId === sellerId && comparison.noticeId === selectedNotice.id) setComparison(null); else void compareDrafts(); }}>{comparing ? <span className="spinner small"/> : null}{comparison?.sellerId === sellerId && comparison.noticeId === selectedNotice.id ? "Close compare" : "Compare drafts"}</button><button className="outline-btn" disabled={loading} onClick={regenerate}><Sparkles size={15}/> Regenerate</button></div></div>
          <div className="notice-card"><div className="notice-card-icon"><FileText size={17}/></div><div className="notice-card-body"><div className="notice-card-heading"><strong>Suspension notice</strong><span>{selectedNotice.date}</span></div><p className={noticeExpanded ? "" : "notice-clamped"}>{selectedNotice.text}</p><span className="asin-pill">ASIN {selectedNotice.asin}</span></div><button className="icon-button" title={noticeExpanded ? "Collapse notice" : "Expand notice"} aria-label={noticeExpanded ? "Collapse notice" : "Expand notice"} onClick={() => setNoticeExpanded((v) => !v)}><ArrowRight size={15}/></button></div>
          <div className="memory-bar"><div className="memory-status"><div className={`memory-icon ${memoryOn ? "on" : "off"}`}><Sparkles size={16}/></div><div><strong>Appeal memory</strong><span>{memoryOn ? "Draft grounded in past outcomes" : "Drafting from notice only"}</span></div></div><div className="toggle-group"><span className={!memoryOn ? "faded" : ""}>ON</span><Switch checked={memoryOn} onCheckedChange={setMemoryOn} aria-label="Use appeal memory"/><span className={memoryOn ? "faded" : ""}>OFF</span></div></div>
          {poa && draftWhy && <section className="why-card"><div className="why-icon"><Lightbulb size={16}/></div><div><strong>Why this draft</strong><p>{!draftWhy.memoryUsed ? "Memory is off; 0 prior outcomes were used (0 rejected, 0 reinstated)." : draftWhy.priorOutcomes === 0 ? `No prior outcome for ${poa.violation_type} was available (0 used: 0 rejected, 0 reinstated).` : `Used ${draftWhy.priorOutcomes} prior ${poa.violation_type} outcome${draftWhy.priorOutcomes === 1 ? "" : "s"}: ${draftWhy.rejections} rejected and ${draftWhy.reinstatements} reinstated.`}<br/><span>{draftWhy.citedMemories} cited memor{draftWhy.citedMemories === 1 ? "y" : "ies"}</span></p></div></section>}
          {poa && draftWhy && <section className={`strategy-card ${draftWhy.escalation ? "strategy-warning" : ""}`}><div className="strategy-mark"><Sparkles size={16}/></div><div><strong>{draftWhy.escalation ? "Escalation needed" : "Memory strategy"}</strong><p>{!draftWhy.memoryUsed ? "Memory is off; no recalled strategy was applied." : draftWhy.strategy || "No strategy was returned by reflection."}</p>{draftWhy.escalation && <p className="strategy-warning-text">{draftWhy.escalation}</p>}</div></section>}
          {compareError && <div className="compare-error" role="alert">{compareError}</div>}
          {comparison?.sellerId === sellerId && comparison.noticeId === selectedNotice.id && <section className="compare-view"><header><div><span className="eyebrow">SAME NOTICE · SIDE BY SIDE</span><strong>Memory comparison</strong></div><button className="icon-button" onClick={() => setComparison(null)} aria-label="Close comparison"><X size={16}/></button></header><div className="compare-grid"><ComparisonColumn title="MEMORY OFF" poa={comparison.off.poa} why={comparison.off.why}/><ComparisonColumn title="MEMORY ON" poa={comparison.on.poa} why={comparison.on.why}/></div></section>}
          {loading && <div className="loading-card" role="status"><div className="spinner"/> {modelStatus || "Drafting your Plan of Action…"}</div>}{draftError && <div className="loading-card memory-error" role="alert">{draftError}</div>}{poa ? <div className="poa-card"><div className="poa-head"><div><span className="eyebrow">DRAFT RESPONSE</span><span className="editable">EDITABLE</span></div><button className="text-action copy-action" onClick={() => void copyDraft()} title="Copy draft"><Copy size={15}/>{copyState || "Copy"}</button></div>{poa.no_history_notice && <div className="no-history"><Lightbulb size={15}/>{poa.no_history_notice}</div>}
            <section className="poa-section"><h3><span>01</span> Root cause</h3><p contentEditable suppressContentEditableWarning onBlur={(event) => updateDraftText("root_cause", null, event.currentTarget.innerText)}>{poa.root_cause}</p></section>
            <section className="poa-section"><h3><span>02</span> Corrective actions</h3><ul>{poa.corrective_actions.map((a, i) => <li key={i} contentEditable suppressContentEditableWarning onBlur={(event) => updateDraftText("corrective_actions", i, event.currentTarget.innerText)}>{a}</li>)}</ul></section>
            <section className="poa-section"><h3><span>03</span> Preventive measures</h3><ul>{poa.preventive_measures.map((a, i) => <li key={i} contentEditable suppressContentEditableWarning onBlur={(event) => updateDraftText("preventive_measures", i, event.currentTarget.innerText)}>{a}</li>)}</ul></section>
            <section className="poa-section checklist"><h3><span>04</span> Evidence checklist</h3>{poa.evidence_checklist.map((a, i) => <label key={i}><input type="checkbox"/><span>{a}{draftWhy?.evidenceSupport[a] && <small className="evidence-strength">{draftWhy.evidenceSupport[a]}</small>}</span></label>)}</section>
            <div className="human-review"><ShieldCheck size={15}/> A human reviews and submits every appeal.</div></div> : null}
          <div className="outcome-card"><div className="outcome-heading"><div><strong>Record outcome</strong><span>Help improve future drafts</span></div><span className="optional">OPTIONAL</span></div><textarea value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Add a reason or notes about the outcome…"/><div className="outcome-options"><fieldset><legend>POA style</legend><label><input type="radio" name="outcome-style" value="generic_template" checked={outcomeStyle === "generic_template"} onChange={() => setOutcomeStyle("generic_template")}/><span>Generic template</span></label><label><input type="radio" name="outcome-style" value="structured_poa" checked={outcomeStyle === "structured_poa"} onChange={() => setOutcomeStyle("structured_poa")}/><span>Structured POA</span></label></fieldset><fieldset className="attached-evidence"><legend>Evidence actually attached</legend><small>Select only files included with this appeal.</small><div>{selectedSeller.evidenceOnFile.map((item) => <label key={item}><input type="checkbox" checked={attachedEvidence.includes(item)} onChange={(event) => setAttachedEvidence((prior) => event.target.checked ? [...prior, item] : prior.filter((value) => value !== item))}/><span>{item.replace(/_/g, " ")}</span></label>)}</div></fieldset></div><div className="outcome-buttons">{outcomeSaved && <span className="outcome-saved">{outcomeSaved}</span>}<button className="reject-btn" disabled={outcomeSaving} onClick={() => void recordOutcome("rejected")}><ThumbsDown size={15}/> Rejected</button><button className="reinstate-btn" disabled={outcomeSaving} onClick={() => void recordOutcome("reinstated")}><ThumbsUp size={15}/> Reinstated</button></div></div>
        </article>
        <aside className={`memory-panel ${showMemory ? "" : "panel-hidden"}`}><div className="memory-panel-head"><div><div className="eyebrow">REINSTATE MEMORY</div><h3>What we’ve learned</h3></div><button className="icon-button" onClick={() => setShowMemory(false)}><X size={16}/></button></div>{memoryError && <div className={`consolidating ${memoryError.startsWith("Memory is busy") ? "memory-busy" : "memory-error"}`}>{memoryError}</div>}{memory.consolidating && <div className="consolidating"><span className="spinner small"/> Consolidating new outcome…</div>}<div className="panel-section citations-section"><div className="panel-label"><BookOpen size={14}/> DRAFT CITATIONS <span>{poa?.citations.length ?? 0}</span></div>{poa?.citations.length ? poa.citations.map((citation) => <div className="citation-card" key={citation.memory_id}><div className="citation-id">{citation.memory_id}<span>{citation.bank}</span></div><p>{citation.fact}</p></div>) : <div className="empty-citations">{memoryOn ? "No memories cited in this draft." : "Memory is off; this draft has no citations."}</div>}</div><div className="panel-section"><div className="panel-label"><Activity size={14}/> OBSERVATIONS <span>{memory.observations.length}</span></div>{memory.observations.map((o) => <ObservationRow key={`${o.bank}:${o.id}`} observation={o}/>)}</div><div className="panel-section model-section"><div className="panel-label"><Lightbulb size={14}/> MENTAL MODEL</div><div className="model-card"><strong>Inauthentic item appeals</strong><MarkdownContent text={memory.mental_model} className="model-markdown"/><span>Updated from synthetic history</span></div></div><div className="panel-section retained-section"><div className="panel-label"><Clock3 size={14}/> RECENTLY RETAINED</div>{memory.recent_items.slice(0, 3).map((item, i) => <div className="retained" key={i}><div className="retained-icon"><MessageSquareText size={14}/></div><span>{item}</span></div>)}</div><div className="panel-footer"><span className="green-dot"/> Synthetic memory · Demo data</div></aside>
        {!showMemory && <button className="show-panel" onClick={() => setShowMemory(true)}><BookOpen size={15}/> Memory</button>}
        </div><footer className="bottom-bar"><div><span className="green-dot"/> Draft saved locally <span className="dot-sep">·</span> Not submitted</div><button className="submit-btn" onClick={() => setShowReview(true)}><Send size={14}/> Review draft</button></footer>
      </section>
    </div>
    {(showHelp || showReview) && <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) { setShowHelp(false); setShowReview(false); } }}><section className="dialog" role="dialog" aria-modal="true" aria-labelledby="dialog-title"><div className="dialog-head"><div><div className="eyebrow">{showHelp ? "REINSTATE DEMO" : "FINAL REVIEW"}</div><h2 id="dialog-title">{showHelp ? "Appeal workspace guide" : "Review your draft"}</h2></div><button className="icon-button" aria-label="Close" onClick={() => { setShowHelp(false); setShowReview(false); }}><X size={17}/></button></div>{showHelp ? <div className="dialog-content"><p>Use the inbox to choose a seller and notice. Reinstate drafts a Plan of Action from the notice and, when enabled, relevant memory.</p><p>Review the root cause, actions, and evidence checklist. Record a reinstatement or rejection to add the demo outcome to memory.</p><div className="dialog-note"><ShieldCheck size={16}/> This is a synthetic demo. Drafts are not submitted to Amazon.</div></div> : <div className="dialog-content">{poa ? <><p><strong>{selectedSeller.name}</strong> · {selectedNotice.title} · ASIN {selectedNotice.asin}</p><div className="review-section"><h3>Root cause</h3><p>{poa.root_cause}</p></div><div className="review-section"><h3>Corrective actions</h3><ul>{poa.corrective_actions.map((item, i) => <li key={i}>{item}</li>)}</ul></div><div className="review-section"><h3>Preventive measures</h3><ul>{poa.preventive_measures.map((item, i) => <li key={i}>{item}</li>)}</ul></div><div className="review-section"><h3>Evidence checklist</h3><ul>{poa.evidence_checklist.map((item, i) => <li key={i}>{item}</li>)}</ul></div><div className="dialog-note"><ShieldCheck size={16}/> This review is local to the demo; nothing is submitted.</div></> : <p>Generate a draft first to review its contents.</p>}</div>}<div className="dialog-actions"><button className="submit-btn" onClick={() => { setShowHelp(false); setShowReview(false); }}>Done</button></div></section></div>}
  </main>;
}
