"use client";
import type { DocumentCounts } from "@/lib/document-history";

export function DocumentChecklist({ available, recommended, selected, onChange, counts }: {
  available: string[]; recommended: string[]; selected: string[];
  onChange: (items: string[]) => void; counts: DocumentCounts;
}) {
  const missing = [...new Set(recommended)].filter((item) => !available.includes(item));
  function history(item: string) {
    const count = counts[item.toLowerCase()];
    return count ? count.worked + " of " + count.used + " retrieved uses reinstated" : "No retrieved uses";
  }
  return <aside className="document-checklist">
    <h3>Documents</h3>
    <p>Tick only documents you actually attached.</p>
    <h4>Seller has</h4>
    {available.length ? available.map((item) => <label key={item}>
      <input type="checkbox" checked={selected.includes(item)} onChange={(event) =>
        onChange(event.target.checked ? [...selected, item] : selected.filter((value) => value !== item))}/>
      <span>{item.replace(/_/g, " ")}<small>Documents that worked before · {history(item)}</small></span>
    </label>) : <p>No documents listed.</p>}
    <h4>Missing from seller's list</h4>
    {missing.length ? missing.map((item) => <p key={item}>{item.replace(/_/g, " ")}<small>Documents that worked before · {history(item)}</small></p>) : <p>None from the suggested list.</p>}
    <small>Counts use retrieved outcomes for this violation type.</small>
  </aside>;
}
