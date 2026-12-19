"use client";
import { useState } from "react";
import { documentNames } from "@/lib/intake-schema";
import type { SellerRow } from "@/lib/repository";

export function SellerForm({ onCreated }: { onCreated: (seller: SellerRow) => void }) {
  const [name, setName] = useState("");
  const [category, setCategory] = useState("");
  const [documents, setDocuments] = useState<string[]>([]);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  async function save() {
    setBusy(true); setMessage("");
    try {
      const response = await fetch("/api/sellers", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ workspace_id: "sandbox", name, category, documents }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Could not save the seller.");
      onCreated(data.seller); setName(""); setCategory(""); setDocuments([]);
    } catch (error) { setMessage(error instanceof Error ? error.message : "Could not save the seller."); }
    finally { setBusy(false); }
  }
  return <section className="seller-form">
    <h3>Create a seller</h3>
    <label>Seller name <input value={name} maxLength={120} onChange={(event) => setName(event.target.value)}/></label>
    <label>Category <input value={category} maxLength={120} onChange={(event) => setCategory(event.target.value)}/></label>
    <fieldset><legend>My documents</legend><small>Names only. Do not upload documents.</small>
      {documentNames.map((item) => <label key={item}><input type="checkbox" checked={documents.includes(item)}
        onChange={(event) => setDocuments((prior) => event.target.checked ? [...prior, item] : prior.filter((value) => value !== item))}/> {item.replace(/_/g, " ")}</label>)}
    </fieldset>
    {message && <p role="status">{message}</p>}
    <button className="outline-btn" disabled={busy || !name.trim() || !category.trim()} onClick={() => void save()}>Save seller</button>
  </section>;
}
