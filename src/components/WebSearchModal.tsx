import { useEffect, useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  SOURCE_META,
  formatAmount,
  getWebSearchResult,
  type InvoiceRow,
} from "../lib/classifier";

export interface WebApplyPayload {
  rowId: string;
  supplier: string;
  category: string;
  subCategory: string;
  confidence: number;
  learn: boolean;
}

interface Props {
  row: InvoiceRow | null;
  onClose: () => void;
  onApply: (payload: WebApplyPayload) => void;
}

function Spinner({ className = "w-5 h-5" }: { className?: string }) {
  return (
    <svg className={`anim-spin ${className}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
      <path d="M12 3a9 9 0 1 0 9 9" />
    </svg>
  );
}

function extractTags(title: string, snippet: string): string[] {
  const stopwords = new Set([
    "של", "על", "עם", "מן", "הוא", "היא", "אין", "יש", "לא", "עבור", "שירותי", "שירות",
    "חנות", "רשת", "חברת", "חברה", "פתרונות", "מוצרי", "the", "and", "for",
  ]);
  const words = `${title} ${snippet}`
    .replace(/[^\p{L}\p{N}\s/-]/gu, " ")
    .split(/\s+/)
    .filter((w) => w.length > 1 && !stopwords.has(w.toLowerCase()));
  return Array.from(new Set(words)).slice(0, 7);
}

export default function WebSearchModal({ row, onClose, onApply }: Props) {
  const [phase, setPhase] = useState<"loading" | "done">("loading");

  useEffect(() => {
    setPhase("loading");
    const t = window.setTimeout(() => setPhase("done"), 450);
    return () => window.clearTimeout(t);
  }, [row?.id]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const result = useMemo(() => (row ? getWebSearchResult(row.supplierName) : null), [row]);
  const tags = useMemo(
    () => (result && phase === "done" ? extractTags(result.title, result.snippet) : []),
    [result, phase],
  );

  if (!row || !result) return null;

  const hasCurrent = Boolean(row.category);
  const sameAsCurrent =
    hasCurrent && row.category === result.suggestedCat && row.subCategory === result.suggestedSub;

  const apply = (learn: boolean) =>
    onApply({
      rowId: row.id,
      supplier: row.supplierName,
      category: result.suggestedCat,
      subCategory: result.suggestedSub,
      confidence: learn ? 100 : 85,
      learn,
    });

  return (
    <AnimatePresence>
      <motion.div
        key="web-search-overlay"
        className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.2 }}
      >
        <div className="absolute inset-0 bg-pine-950/60" onClick={onClose} aria-hidden />

        <motion.div
          key="web-search-modal"
          initial={{ opacity: 0, y: 24, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 16, scale: 0.97 }}
          transition={{ type: "spring", stiffness: 380, damping: 30 }}
          className="relative flex max-h-[88vh] w-full max-w-[600px] flex-col overflow-hidden rounded-lg border border-line bg-card shadow-pop"
        >
          {/* כותרת */}
          <header className="border-b border-line bg-pine-900 px-5 py-4 text-white">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="text-2xl">🔍</span>
                <div>
                  <h2 className="font-display text-3xl leading-8">{row.supplierName}</h2>
                  <p className="text-xs text-pine-200" dir="ltr">
                    ע.מ. {row.vatId || row.supplierVatId || "—"} · {formatAmount(row.totalWithVat, row.currency)} · #
                    {row.invoiceNumber}
                  </p>
                </div>
              </div>
              <button
                onClick={onClose}
                aria-label="סגירה"
                className="rounded-md border border-pine-700 bg-pine-800 p-1.5 text-pine-100 transition hover:bg-pine-700 hover:text-white"
              >
                <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                  <path d="M6 6l12 12M18 6 6 18" />
                </svg>
              </button>
            </div>
            {/* סיווג נוכחי */}
            <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
              <span className="text-pine-200">סיווג נוכחי:</span>
              {hasCurrent ? (
                <>
                  <span className="rounded-md bg-pine-800 px-2 py-1 font-bold text-pine-50">
                    {row.category}
                    <span className="mx-1 text-gold-300">‹</span>
                    {row.subCategory || "—"}
                  </span>
                  {row.source && (
                    <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-bold ${SOURCE_META[row.source].chip}`}>
                      <span className={`h-1.5 w-1.5 rounded-full ${SOURCE_META[row.source].dot}`} />
                      {SOURCE_META[row.source].label} · {row.confidence}%
                    </span>
                  )}
                </>
              ) : (
                <span className="rounded-md border border-dashed border-pine-500 bg-pine-800/60 px-2 py-1 font-bold text-pine-200">
                  ללא סיווג — ממתינה לבדיקה
                </span>
              )}
            </div>
          </header>

          {/* גוף */}
          <div className="thin-scroll flex-1 overflow-y-auto px-5 py-4">
            {phase === "loading" ? (
              <div className="space-y-3">
                <div className="flex items-center gap-2 text-sm font-bold text-pine-600">
                  <Spinner className="w-4 h-4" /> סורק מקורות מידע על הספק…
                </div>
                <div className="scan-loading h-24 rounded-md border border-line/60" />
                <div className="scan-loading h-8 w-2/3 rounded-md border border-line/60" />
              </div>
            ) : result.found ? (
              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.25 }}
                className="space-y-4"
              >
                {/* תוצאת החיפוש */}
                <div className="rounded-md border border-line bg-card p-4 transition-shadow hover:shadow-md">
                  <div className="text-[11px] font-bold" dir="ltr">
                    <span className="text-pine-500">www.</span>
                    <span className="text-ink-soft">
                      {row.supplierName.replace(/[^\p{L}\p{N}]+/gu, "-").toLowerCase()}.co.il
                    </span>
                  </div>
                  <div className="mt-1 text-base font-extrabold text-[#1a4c8b]">{result.title}</div>
                  <div className="mt-1 text-sm leading-5 text-ink-soft">{result.snippet}</div>
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {tags.map((t) => (
                      <span key={t} className="rounded-full border border-pine-200 bg-pine-50 px-2 py-0.5 text-[11px] font-bold text-pine-700">
                        {t}
                      </span>
                    ))}
                  </div>
                </div>

                {/* המלצת המנוע */}
                <div className="rounded-md border-2 border-gold-400 bg-gold-100/60 p-4">
                  <div className="flex items-center gap-2 text-[11px] font-extrabold tracking-wide text-gold-700">
                    <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M12 2 15 9l7 .8-5.2 4.7 1.5 7L12 17.8 5.7 21.5l1.5-7L2 9.8 9 9l3-7Z" />
                    </svg>
                    המלצת מנוע הסיווג
                  </div>
                  <div className="mt-2 flex items-center gap-2 text-lg font-extrabold text-pine-900">
                    <span className="rounded bg-pine-700 px-2.5 py-1 text-white">{result.suggestedCat}</span>
                    <svg className="w-5 h-5 text-gold-600" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M19 12H5m6-6-6 6 6 6" />
                    </svg>
                    <span className="rounded bg-gold-400 px-2.5 py-1 text-pine-950">{result.suggestedSub}</span>
                  </div>
                  {sameAsCurrent && (
                    <div className="mt-2 text-[11px] font-bold text-good">✓ זהה לסיווג הנוכחי — החלה תרענן את המקור והביטחון</div>
                  )}
                  {hasCurrent && !sameAsCurrent && (
                    <div className="mt-2 text-[11px] font-bold text-warn">
                      ההמלצה שונה מהסיווג הנוכחי — ההחלה תחליף אותו בשורה זו
                    </div>
                  )}
                  <p className="mt-2 text-[11px] leading-4 text-ink-soft">
                    <b className="text-pine-700">החל</b> — לשורה זו בלבד, ביטחון 85% · <b className="text-pine-700">למד והחל</b> — נשמר במילון, ביטחון 100%, מוחל על כל חשבוניות הספק
                  </p>
                </div>
              </motion.div>
            ) : (
              <div className="rounded-md border border-dashed border-line bg-pine-50/50 p-5 text-center">
                <div className="font-display text-2xl text-pine-700">{result.title}</div>
                <p className="mt-1 text-sm text-ink-soft">{result.snippet}</p>
              </div>
            )}
          </div>

          {/* פעולות */}
          <footer className="flex flex-wrap items-center justify-end gap-2 border-t border-line bg-pine-50/70 px-5 py-3.5">
            <button
              onClick={onClose}
              className="rounded-md border border-line bg-card px-4 py-2 text-sm font-bold text-ink-soft transition hover:border-pine-300 hover:text-pine-700"
            >
              ❌ בטל
            </button>
            <button
              onClick={() => apply(false)}
              disabled={phase !== "done" || !result.found}
              className="rounded-md bg-good px-4 py-2 text-sm font-extrabold text-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-md active:translate-y-0 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:translate-y-0"
            >
              ✅ החל
            </button>
            <button
              onClick={() => apply(true)}
              disabled={phase !== "done" || !result.found}
              className="rounded-md bg-[#2c4a8a] px-4 py-2 text-sm font-extrabold text-white shadow-sm transition hover:-translate-y-0.5 hover:bg-[#35589f] hover:shadow-md active:translate-y-0 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:translate-y-0"
            >
              🧠 למד והחל
            </button>
          </footer>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}
