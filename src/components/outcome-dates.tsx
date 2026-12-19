"use client";

import { CalendarDays } from "lucide-react";

type OutcomeDatesProps = {
  filedAt: string;
  decidedAt: string;
  onFiledChange: (value: string) => void;
  onDecidedChange: (value: string) => void;
};

export function outcomeDatesValid(filedAt: string, decidedAt: string) {
  return !filedAt || !decidedAt || decidedAt >= filedAt;
}

export function OutcomeDates({ filedAt, decidedAt, onFiledChange, onDecidedChange }: OutcomeDatesProps) {
  const valid = outcomeDatesValid(filedAt, decidedAt);

  return <div className="outcome-date-section">
    <div className="outcome-date-grid">
      <label className="outcome-date-field">
        <span><CalendarDays size={15} aria-hidden="true"/> Filed date <small>Optional</small></span>
        <input type="date" value={filedAt} max={decidedAt || undefined} onChange={(event) => onFiledChange(event.target.value)}/>
      </label>
      <label className="outcome-date-field">
        <span><CalendarDays size={15} aria-hidden="true"/> Decision date <small>Optional</small></span>
        <input type="date" value={decidedAt} min={filedAt || undefined} aria-invalid={!valid} onChange={(event) => onDecidedChange(event.target.value)}/>
      </label>
    </div>
    {!valid && <p className="outcome-date-error" role="alert">Decision date must be on or after the filed date.</p>}
  </div>;
}
