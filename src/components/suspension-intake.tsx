"use client";
import { useState } from "react";
import type { ParsedSuspension, ViolationType } from "@/lib/suspension-parser";
import type { SellerRow } from "@/lib/repository";
import { SellerForm } from "./seller-form";

const types: { value: ViolationType; label: string }[] = [
  { value: "inauthentic", label: "Authenticity" },
  { value: "used_as_new", label: "Used as new" },
  { value: "ip_complaint", label: "Intellectual property" },
];
const emptyFields = (): ParsedSuspension => ({
  asin: { value: null, note: "Please enter or confirm" },
  product: { value: null, note: "Please enter or confirm" },
  date: { value: null, note: "Please enter or confirm" },
  complaintCount: { value: null, note: "Please enter or confirm" },
  violationType: { value: null, note: "Please enter or confirm" },
});

export function SuspensionIntake() {
  const [text, setText] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [fields, setFields] = useState<ParsedSuspension | null>(null);
  const [sellers, setSellers] = useState<SellerRow[]>([]);
  const [sellerId, setSellerId] = useState("");
  const [saved, setSaved] = useState("");
  const [createSeller, setCreateSeller] = useState(false);

  async function loadSellers() {
    try {
      const response = await fetch("/api/sellers?workspace_id=sandbox");
      const data = await response.json();
      if (!response.ok) throw new Error("Unavailable");
      setSellers(data.sellers);
    } catch { setMessage("Could not load sellers. Please try again."); }
  }

  async function readFile(next: File | null) {
    setFile(next); setFields(null); setMessage("");
    if (!next) return;
    if (next.size > 2 * 1024 * 1024 || !/\.(txt|eml|pdf)$/i.test(next.name)) {
      setFile(null); setText("");
      setMessage("Choose a .txt, .eml or text PDF up to 2 MB, or paste the notice below.");
      return;
    }
    setBusy(true);
    try {
      const form = new FormData();
      form.set("workspace_id", "sandbox"); form.set("file", next);
      const response = await fetch("/api/intake/extract", { method: "POST", body: form });
      const data = await response.json();
      if (!response.ok || !data.text) throw new Error("Unreadable");
      setText(data.text);
    } catch {
      setFile(null);
      setFields(emptyFields());
      setMessage("We couldn't read this, fill in these fields by pasting the notice below.");
      await loadSellers();
    } finally { setBusy(false); }
  }

  async function review() {
    setBusy(true);
    try {
      if (!text.trim()) {
        setFields(emptyFields());
        setMessage("We couldn't read this, fill in these fields.");
        await loadSellers();
        return;
      }
      const response = await fetch("/api/intake/parse", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ workspace_id: "sandbox", text }),
      });
      const data = await response.json();
      if (!response.ok || data.unreadable) throw new Error("Unreadable");
      setFields(data); setMessage("");
    } catch {
      setFields(emptyFields());
      setMessage("We couldn't read this, fill in these fields.");
    } finally { setBusy(false); }
    await loadSellers();
  }

  async function confirm() {
    if (!fields || !fields.violationType.value || !sellerId || !text.trim()) return;
    if (fields.asin.value && !/^B0[A-Z0-9]{8}$/i.test(fields.asin.value)) {
      setMessage("Enter a valid ASIN or leave it blank."); return;
    }
    setBusy(true); setMessage("");
    try {
      const form = new FormData();
      form.set("workspace_id", "sandbox");
      form.set("fields", JSON.stringify({
        seller_id: sellerId, notice_text: text, asin: fields.asin.value || null,
        product: fields.product.value || null, notice_date: fields.date.value || null,
        complaint_count: fields.complaintCount.value, violation_type: fields.violationType.value,
      }));
      if (file) form.set("file", file);
      const response = await fetch("/api/intake/confirm", { method: "POST", body: form });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Could not save this suspension.");
      setSaved(data.id);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not save this suspension.");
    } finally { setBusy(false); }
  }

  function updateString(key: "asin" | "product" | "date", value: string) {
    setFields((prior) => prior && ({ ...prior, [key]: { value: value || null, note: "Edited by you" } }));
  }
  return <main className="intake-page">
    <a href="/sandbox">← Sandbox</a>
    <p className="dialog-note">Demo build: shared sandbox, don't upload real account data.</p>
    <h1>New suspension</h1>
    {saved ? <div role="status"><h2>Suspension saved</h2><a href={"/sandbox?case=" + encodeURIComponent(saved)}>Open appeal draft</a></div> : <>
      {message && <p role="status">{message}</p>}
      {!fields ? <>
        <label>Notice file <input type="file" accept=".txt,.eml,.pdf" disabled={busy} onChange={(event) => void readFile(event.target.files?.[0] || null)}/></label>
        <p>Text files, email or text PDF. Maximum 2 MB. Images are not supported.</p>
        <label>Notice text <textarea value={text} onChange={(event) => { setText(event.target.value); setFile(null); }} rows={12} placeholder="Paste the suspension notice"/></label>
        <button className="outline-btn" disabled={busy} onClick={() => void review()}>Review fields</button>
      </> : <>
        <h2>Review suspension</h2>
        <p>Check every field before confirming.</p>
        {(["asin", "product", "date"] as const).map((key) => <label key={key}>
          {{ asin: "ASIN", product: "Product name", date: "Notice date" }[key]}
          <input value={fields[key].value ?? ""} onChange={(event) => updateString(key, event.target.value)}/>
          <small>{fields[key].note}</small>
        </label>)}
        <label>Complaint count
          <input type="number" min="0" value={fields.complaintCount.value ?? ""} onChange={(event) => setFields({ ...fields, complaintCount: { value: event.target.value === "" ? null : Number(event.target.value), note: "Edited by you" } })}/>
          <small>{fields.complaintCount.note}</small>
        </label>
        <label>Violation type
          <select value={fields.violationType.value ?? ""} onChange={(event) => setFields({ ...fields, violationType: { value: (event.target.value || null) as ViolationType | null, note: "Selected by you" } })}>
            <option value="">Choose a type</option>{types.map((type) => <option key={type.value} value={type.value}>{type.label}</option>)}
          </select><small>{fields.violationType.note}</small>
        </label>
        <label>Seller
          <select value={sellerId} onChange={(event) => setSellerId(event.target.value)}>
            <option value="">Choose a seller</option>{sellers.map((seller) => <option key={seller.id} value={seller.id}>{seller.name}</option>)}
          </select>
        </label>
        <button className="outline-btn" onClick={() => setCreateSeller((value) => !value)}>{createSeller ? "Cancel new seller" : "Create seller"}</button>
        {createSeller && <SellerForm onCreated={(seller) => {
          setSellers((prior) => [...prior, seller]); setSellerId(seller.id); setCreateSeller(false); setMessage("");
        }}/>}
        <label>Notice text <textarea rows={8} value={text} onChange={(event) => setText(event.target.value)}/></label>
        <button className="outline-btn" disabled={busy} onClick={() => { setFields(null); setMessage(""); }}>Back</button>
        <button className="submit-btn" disabled={busy || !sellerId || !fields.violationType.value || !text.trim()} onClick={() => void confirm()}>Confirm</button>
      </>}
    </>}
  </main>;
}
