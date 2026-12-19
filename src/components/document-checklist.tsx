"use client";
import type { DocumentCounts } from "@/lib/document-history";

export function DocumentChecklist({ available, recommended, selected, onChange, counts }: {
  available: string[]; recommended: string[]; selected: string[];
  onChange: (items: string[]) => void; counts: DocumentCounts;
}) {
  const missing = [...new Set(recommended)].filter((item) => !available.includes(item));
  function history(item: string) {
    const count = counts[item.toLowerCase()];
    return count ? count.worked + " of " + count.used + " past appeals reinstated" : "No matching past appeals";
  }
  return <aside className="document-checklist">
    <h3>Documents</h3>
    <p>Tick only documents you actually attached.</p>
    <h4>Documents that worked before</h4>
    <p>Seller has</p>
    {available.length ? available.map((item) => <label key={item}>
      <input type="checkbox" checked={selected.includes(item)} onChange={(event) =>
        onChange(event.target.checked ? [...selected, item] : selected.filter((value) => value !== item))}/>
      <span>{item.replace(/_/g, " ")}<small>{history(item)}</small></span>
    </label>) : <p>No documents listed.</p>}
    <h4>Missing from seller's list</h4>
    {missing.length ? missing.map((item) => <p key={item}>{item.replace(/_/g, " ")}<small>{history(item)}</small></p>) : <p>None from the suggested list.</p>}
    <small>Counts come from the past appeals used for this suspension type.</small>
  </aside>;
}
