"use client";
import { BrandLogo } from "@/components/brand-logo";
import { useEffect, useMemo, useState } from "react";
import { summarizeResults, type ResultRecord } from "@/lib/results";
import type { WorkspaceId } from "@/lib/workspace";

export function ResultsPage({ workspace }: { workspace: WorkspaceId }) {
  const [records, setRecords] = useState<ResultRecord[]>([]);
  const [seller, setSeller] = useState("");
  const [message, setMessage] = useState("Loading results…");
  const [dailySales, setDailySales] = useState("");
  const [daysOffline, setDaysOffline] = useState("");
  useEffect(() => {
    let active = true;
    fetch("/api/results?workspace_id=" + workspace).then(async (response) => {
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Could not load results.");
      if (active) { setRecords(data.records); setMessage(data.warning || ""); }
    }).catch((error) => { if (active) setMessage(error.message || "Could not load results."); });
    return () => { active = false; };
  }, [workspace]);
  const sellers = useMemo(() => [...new Map(records.map((row) => [row.sellerId, row.sellerName])).entries()], [records]);
  const summary = useMemo(() => summarizeResults(seller ? records.filter((row) => row.sellerId === seller) : records), [records, seller]);
  const percent = (value: number | null) => value === null ? "No data" : Math.round(value * 100) + "%";
  const sales = dailySales !== "" && Number.isFinite(Number(dailySales)) && Number(dailySales) >= 0 ? Number(dailySales) : null;
  const days = daysOffline !== "" && Number.isFinite(Number(daysOffline)) && Number(daysOffline) >= 0 ? Number(daysOffline) : null;
  const format = (value: number) => new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 }).format(value);
  return <main className="intake-page results-page">
    <header className="sandbox-header"><a href="/" className="landing-brand"><BrandLogo/></a><a href={workspace === "demo" ? "/demo" : "/sandbox"}>Back to {workspace === "demo" ? "Demo" : "Sandbox"}</a></header>
    <h1>My results</h1>
    {workspace === "demo" && <p>Synthetic Demo history and recorded demo outcomes.</p>}
    {workspace === "sandbox" && <p>Shared Sandbox results.</p>}
    {message && <p role="status">{message}</p>}
    <label>Seller <select value={seller} onChange={(event) => setSeller(event.target.value)}>
      <option value="">All sellers</option>{sellers.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
    </select></label>
    <div className="result-stats">
      {[["Appeals filed", summary.appealsFiled], ["Reinstated", summary.reinstated],
        ["Average days to decision", summary.averageDays === null ? "No data" : format(summary.averageDays)],
        ["Generic win rate", percent(summary.genericRate)], ["Structured win rate", percent(summary.structuredRate)]].map(([label, value]) =>
        <article key={label}><small>{label}</small><strong>{value}</strong></article>)}
    </div>
    <p>Average uses {summary.durationCount} outcomes with both dates.</p>
    <section><h2>Win rate over time</h2>
      {summary.overTime.length ? <table><thead><tr><th>Decision month</th><th>Decisions</th><th>Win rate</th></tr></thead>
        <tbody>{summary.overTime.map((row) => <tr key={row.month}><td>{row.month}</td><td>{row.count}</td>
          <td><span className="rate-bar" style={{ width: Math.max(2, row.rate * 100) + "%" }}/>{percent(row.rate)}</td></tr>)}</tbody>
      </table> : <p>No dated decisions yet.</p>}
    </section>
    <section><h2>Estimate sales offline</h2>
      <p>Enter your own daily sales. The estimate assumes all of those sales are affected.</p>
      <label>Daily sales in your currency <input type="number" min="0" step="any" value={dailySales} onChange={(event) => setDailySales(event.target.value)}/></label>
      <label>Days offline, optional <input type="number" min="0" step="any" value={daysOffline} onChange={(event) => setDaysOffline(event.target.value)}/></label>
      {sales !== null && <p>Estimated sales lost per day · {format(sales)}{days !== null ? " · Total for entered days: " + format(sales * days) : ""}</p>}
    </section>
  </main>;
}
