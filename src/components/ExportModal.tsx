import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  CLASSIFICATION_COL_COUNT,
  ORIGINAL_COL_COUNT,
  type ExportOptions,
} from "../lib/export";

interface Props {
  open: boolean;
  totalRows: number;
  classifiedCount: number;
  onClose: () => void;
  onExport: (opts: ExportOptions) => Promise<void>;
}

function IconDownload({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 4v11m0 0 4-4m-4 4-4-4" />
      <path d="M5 19h14" />
    </svg>
  );
}

function Spinner({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg className={`anim-spin ${className}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
      <path d="M12 3a9 9 0 1 0 9 9" />
    </svg>
  );
}

interface OptionRowProps {
  checked: boolean;
  onChange: (v: boolean) => void;
  title: string;
  desc: string;
}

function OptionRow({ checked, onChange, title, desc }: OptionRowProps) {
  return (
    <label
      className={`flex cursor-pointer items-start justify-between gap-3 rounded-md border px-3.5 py-3 transition-all duration-150 ${
        checked
          ? "border-pine-300 bg-pine-50/80 shadow-[inset_3px_0_0_0_var(--color-pine-500)]"
          : "border-line bg-card hover:border-pine-200 hover:bg-pine-50/40"
      }`}
    >
      <span className="min-w-0">
        <span className={`block text-sm font-extrabold ${checked ? "text-pine-800" : "text-ink"}`}>{title}</span>
        <span className="mt-0.5 block text-[11px] leading-4 text-ink-soft">{desc}</span>
      </span>
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-1 h-4 w-4 shrink-0 accent-pine-600"
      />
    </label>
  );
}

export default function ExportModal({ open, totalRows, classifiedCount, onClose, onExport }: Props) {
  const [onlyClassified, setOnlyClassified] = useState(false);
  const [includeOriginal, setIncludeOriginal] = useState(true);
  const [includeClassification, setIncludeClassification] = useState(true);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) {
      setOnlyClassified(false);
      setIncludeOriginal(true);
      setIncludeClassification(true);
      setBusy(false);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busy) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, busy, onClose]);

  const exportedCount = onlyClassified ? classifiedCount : totalRows;
  const colCount =
    (includeOriginal ? ORIGINAL_COL_COUNT : 0) + (includeClassification ? CLASSIFICATION_COL_COUNT : 0);
  const canExport = exportedCount > 0 && colCount > 0 && !busy;
  const fileName = `חשבוניות_מסווגות_${new Date().toISOString().slice(0, 10)}.xlsx`;

  const handleExport = async () => {
    if (!canExport) return;
    setBusy(true);
    try {
      await onExport({ onlyClassified, includeOriginal, includeClassification });
    } finally {
      setBusy(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="absolute inset-0 bg-pine-950/60"
            onClick={busy ? undefined : onClose}
            aria-hidden
          />

          <motion.div
            initial={{ opacity: 0, y: 26, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 18, scale: 0.97 }}
            transition={{ duration: 0.28, ease: [0.2, 0.8, 0.3, 1] }}
            className="relative w-full max-w-md overflow-hidden rounded-lg border border-line bg-card shadow-pop"
          >
            {/* כותרת */}
            <header className="border-b border-line bg-pine-900 px-5 py-4 text-white">
              <div className="flex items-center gap-3">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md bg-gold-400 text-2xl shadow-sm">
                  📥
                </span>
                <div className="min-w-0">
                  <h2 className="font-display text-3xl leading-8">ייצוא לאקסל</h2>
                  <p className="text-xs text-pine-200">גיליון מסווג עם RTL מלא, כותרות מודגשות וצבעי ביטחון</p>
                </div>
              </div>
              <div className="mt-3 flex items-center gap-2 text-[11px]">
                <span className="text-pine-300">שם הקובץ:</span>
                <span className="truncate rounded border border-pine-700 bg-pine-800/80 px-2 py-0.5 font-mono text-pine-100" dir="ltr">
                  {fileName}
                </span>
              </div>
            </header>

            {/* אפשרויות */}
            <div className="space-y-2.5 px-5 py-4">
              <OptionRow
                checked={onlyClassified}
                onChange={setOnlyClassified}
                title="ייצא רק שורות מסווגות"
                desc={
                  onlyClassified
                    ? `יוצאו ${classifiedCount} שורות עם קטגוריה · ${totalRows - classifiedCount} ידולגו`
                    : `כברירת מחדל מיוצאות כל ${totalRows} השורות, כולל ${totalRows - classifiedCount} ללא קטגוריה`
                }
              />
              <OptionRow
                checked={includeOriginal}
                onChange={setIncludeOriginal}
                title="כלול עמודות מקוריות"
                desc={`${ORIGINAL_COL_COUNT} עמודות מהקובץ המקורי: מספר קובץ, תאריכים, ספק, סכומים, הערות ופקודת יומן`}
              />
              <OptionRow
                checked={includeClassification}
                onChange={setIncludeClassification}
                title="כלול עמודות סיווג"
                desc="קטגוריה, תת־קטגוריה, ביטחון (%) ומקור הסיווג — עם צביעת שורות ירוקה/צהובה/אדומה"
              />

              {/* סיכום היקף */}
              <div className="flex items-center justify-between rounded-md border border-line bg-pine-50/60 px-3.5 py-2.5">
                <span className="text-[11px] font-bold tracking-wide text-ink-soft">היקף הייצוא</span>
                <span className="font-display text-2xl leading-6 text-pine-700 tabular-nums">
                  {exportedCount} <span className="text-base">שורות</span> · {colCount}{" "}
                  <span className="text-base">עמודות</span>
                </span>
              </div>

              {exportedCount === 0 && (
                <div className="flex items-center gap-2 rounded-md border border-bad/40 bg-[#f9e4e2] px-3 py-2 text-xs font-bold text-bad">
                  <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M12 3 2.5 20h19L12 3ZM12 10v4m0 3v.5" />
                  </svg>
                  אין שורות מסווגות לייצוא — בטלו את הסינון או סווגו חשבוניות תחילה
                </div>
              )}
              {colCount === 0 && (
                <div className="flex items-center gap-2 rounded-md border border-bad/40 bg-[#f9e4e2] px-3 py-2 text-xs font-bold text-bad">
                  <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M12 3 2.5 20h19L12 3ZM12 10v4m0 3v.5" />
                  </svg>
                  יש לבחור לפחות קבוצת עמודות אחת לייצוא
                </div>
              )}
            </div>

            {/* תחתית */}
            <footer className="flex items-center justify-between gap-2 border-t border-line bg-pine-50/70 px-5 py-3.5">
              <button
                onClick={onClose}
                disabled={busy}
                className="rounded-md border border-line bg-card px-4 py-2 text-sm font-bold text-ink-soft transition hover:border-pine-300 hover:text-pine-700 disabled:cursor-not-allowed disabled:opacity-40"
              >
                בטל
              </button>
              <button
                onClick={handleExport}
                disabled={!canExport}
                className="inline-flex items-center gap-2 rounded-md bg-good px-6 py-2.5 text-sm font-extrabold text-white shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#166534] hover:shadow-lg active:translate-y-0 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:translate-y-0 disabled:hover:shadow-sm"
              >
                {busy ? <Spinner /> : <IconDownload />}
                {busy ? "מכין את הקובץ…" : "ייצא"}
              </button>
            </footer>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
