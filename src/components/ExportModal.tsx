import { useEffect, useState } from "react";
import type { ExportOptions } from "../lib/export";

interface Props {
  open: boolean;
  totalRows: number;
  classifiedCount: number;
  onClose: () => void;
  onExport: (opts: ExportOptions) => void;
}

export default function ExportModal({ open, totalRows, classifiedCount, onClose, onExport }: Props) {
  const [classifiedOnly, setClassifiedOnly] = useState(false);
  const [includeOriginal, setIncludeOriginal] = useState(true);
  const [includeClassification, setIncludeClassification] = useState(true);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setExporting(false);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const rowsOut = classifiedOnly ? classifiedCount : totalRows;
  const colsOut = (includeOriginal ? 16 : 0) + (includeClassification ? 4 : 0);
  const canExport = rowsOut > 0 && colsOut > 0;
  const today = new Date();
  const dateStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(
    today.getDate(),
  ).padStart(2, "0")}`;

  const checkboxes: { label: string; hint: string; value: boolean; set: (v: boolean) => void }[] = [
    {
      label: "ייצא רק שורות מסווגות",
      hint: `${classifiedCount} מתוך ${totalRows} מסווגות`,
      value: classifiedOnly,
      set: setClassifiedOnly,
    },
    {
      label: "כלול עמודות מקוריות",
      hint: "16 עמודות מה־CSV: ספק, סכום, תאריכים, ע.מ. ועוד",
      value: includeOriginal,
      set: setIncludeOriginal,
    },
    {
      label: "כלול עמודות סיווג",
      hint: "קטגוריה, תת־קטגוריה, ביטחון ומקור סיווג",
      value: includeClassification,
      set: setIncludeClassification,
    },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6">
      <div className="anim-overlay absolute inset-0 bg-pine-950/60" onClick={onClose} aria-hidden />
      <div className="anim-rise relative w-full max-w-md overflow-hidden rounded-lg border border-line bg-card shadow-pop">
        <header className="bg-pine-900 px-5 py-4 text-white">
          <div className="flex items-center gap-2.5">
            <span className="text-2xl">📥</span>
            <div>
              <h2 className="font-display text-3xl leading-8">ייצוא לאקסל</h2>
              <p className="text-xs text-pine-200">גיליון "חשבוניות" · מעוצב עם צבעי ביטחון</p>
            </div>
          </div>
        </header>

        <div className="space-y-2.5 px-5 py-4">
          {checkboxes.map((c) => (
            <label
              key={c.label}
              className={`flex cursor-pointer items-start gap-3 rounded-md border p-3 transition-colors ${
                c.value ? "border-pine-300 bg-pine-50/70" : "border-line bg-card hover:border-pine-200"
              }`}
            >
              <input
                type="checkbox"
                checked={c.value}
                onChange={(e) => c.set(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-pine-600"
              />
              <span>
                <span className="block text-sm font-extrabold">{c.label}</span>
                <span className="block text-[11px] text-ink-soft">{c.hint}</span>
              </span>
            </label>
          ))}

          <div className="rounded-md border border-line bg-pine-50/50 px-3 py-2.5">
            <div className="text-[11px] text-ink-soft">שם הקובץ הצפוי</div>
            <div className="font-mono text-xs font-bold text-pine-700" dir="ltr">
              חשבוניות_מסווגות_{dateStr}.xlsx
            </div>
            <div className="mt-1 font-display text-lg text-pine-800">
              {rowsOut} שורות · {colsOut} עמודות
            </div>
          </div>

          {rowsOut === 0 && (
            <div className="rounded-md border border-bad/40 bg-[#f9e4e2] px-3 py-2 text-[11px] font-bold text-bad">
              אין שורות מסווגות לייצוא — בטלו את סימון "רק שורות מסווגות"
            </div>
          )}
          {colsOut === 0 && (
            <div className="rounded-md border border-bad/40 bg-[#f9e4e2] px-3 py-2 text-[11px] font-bold text-bad">
              יש לבחור לפחות קבוצת עמודות אחת
            </div>
          )}
        </div>

        <footer className="flex items-center justify-end gap-2 border-t border-line bg-pine-50/70 px-5 py-3.5">
          <button
            onClick={onClose}
            className="rounded-md border border-line bg-card px-4 py-2 text-sm font-bold text-ink-soft transition hover:border-pine-300 hover:text-pine-700"
          >
            בטל
          </button>
          <button
            onClick={() => {
              setExporting(true);
              onExport({
                classifiedOnly,
                includeOriginal,
                includeClassification,
              });
            }}
            disabled={!canExport || exporting}
            className="inline-flex items-center gap-2 rounded-md bg-good px-5 py-2 text-sm font-extrabold text-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-md active:translate-y-0 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:translate-y-0"
          >
            {exporting && (
              <svg className="anim-spin w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
                <path d="M12 3a9 9 0 1 0 9 9" />
              </svg>
            )}
            {exporting ? "מכין את הקובץ…" : "ייצא"}
          </button>
        </footer>
      </div>
    </div>
  );
}
