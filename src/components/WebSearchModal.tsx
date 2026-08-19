import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  SOURCE_META,
  getWebSearchResult,
  formatAmount,
  type InvoiceRow,
} from "../lib/classifier";

export interface WebApplyPayload {
  rowId: string;
  category: string;
  subCategory: string;
  mode: "apply" | "learn";
}

interface Props {
  row: InvoiceRow;
  onClose: () => void;
  onApply: (payload: WebApplyPayload) => void;
}

interface SearchResult {
  title: string;
  snippet: string;
  suggestedCat: string;
  suggestedSub: string;
  found: boolean;
}

const STOPWORDS = new Set([
  "בע\"מ",
  "של",
  "עבור",
  "אלו",
  "עסק",
  "יש",
  "על",
  "הכל",
]);

/** חילוץ מילות מפתח מהכותרת והתקציר */
function extractTags(title: string, snippet: string): string[] {
  const tokens = `${title} ${snippet}`
    .split(/[^\u0590-\u05FFa-zA-Z0-9/]+/)
    .map((t) => t.replace(/^ו(?=[\u0590-\u05FF]{2,})/, ""))
    .filter((t) => t.length >= 3 && !STOPWORDS.has(t) && !/^https?$/.test(t));
  const seen = new Set<string>();
  const out: string[] = [];
  for (const t of tokens) {
    if (!seen.has(t) && out.length < 6) {
      seen.add(t);
      out.push(t);
    }
  }
  return out;
}

function Spinner({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg className={`anim-spin ${className}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
      <path d="M12 3a9 9 0 1 0 9 9" />
    </svg>
  );
}

function IconGlobe({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
      <circle cx="12" cy="12" r="9" />
      <path d="M3 12h18M12 3c3 3.6 3 14.4 0 18M12 3c-3 3.6-3 14.4 0 18" />
    </svg>
  );
}

export default function WebSearchModal({ row, onClose, onApply }: Props) {
  const [result, setResult] = useState<SearchResult | null>(null);

  // סריקה מדומה — 300 מ"ש השהיה + תוצאה מהמאגר
  useEffect(() => {
    let cancelled = false;
    setResult(null);
    const t = window.setTimeout(() => {
      if (!cancelled) setResult(getWebSearchResult(row.supplierName));
    }, 300 + Math.random() * 250);
    return () => {
      cancelled = true;
      window.clearTimeout(t);
    };
  }, [row]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const tags = useMemo(
    () => (result ? extractTags(result.title, result.snippet) : []),
    [result],
  );
  const searchUrl = useMemo(
    () => `https://www.google.com/search?q=${encodeURIComponent(row.supplierName)}`,
    [row.supplierName],
  );
  const canApply = !!result && result.found;
  const sameAsCurrent =
    !!result &&
    result.found &&
    row.category === result.suggestedCat &&
    row.subCategory === result.suggestedSub;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6">
      <motion.div
        className="absolute inset-0 bg-pine-950/60"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.2 }}
        onClick={onClose}
        aria-hidden
      />

      <motion.div
        className="relative flex max-h-[90vh] w-full max-w-[600px] flex-col overflow-hidden rounded-lg border border-line bg-card shadow-pop"
        initial={{ opacity: 0, y: 26, scale: 0.96 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 16, scale: 0.97 }}
        transition={{ duration: 0.28, ease: [0.2, 0.8, 0.3, 1] }}
        role="dialog"
        aria-modal="true"
      >
        {/* ======= כותרת ======= */}
        <header className="bg-pine-900 px-5 py-4 text-white">
          <div className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 items-start gap-3">
              <span className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-gold-400/40 bg-pine-800 text-xl">
                🔍
              </span>
              <div className="min-w-0">
                <div className="text-[10px] font-bold tracking-[0.18em] text-gold-300">חיפוש חי באינטרנט</div>
                <h2 className="truncate font-display text-3xl leading-9" title={row.supplierName}>
                  {row.supplierName}
                </h2>
                <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-pine-200">
                  <span className="rounded bg-pine-800 px-2 py-0.5" dir="ltr">ע.מ {row.supplierVatId}</span>
                  <span className="rounded bg-pine-800 px-2 py-0.5 font-bold tabular-nums">
                    {formatAmount(row.totalWithVat, row.currency)}
                  </span>
                  <span className="rounded bg-pine-800 px-2 py-0.5" dir="ltr">#{row.invoiceNumber}</span>
                </div>
              </div>
            </div>
            <button
              onClick={onClose}
              aria-label="סגירה"
              className="shrink-0 rounded-md border border-pine-700 bg-pine-800 p-1.5 text-pine-100 transition hover:bg-pine-700 hover:text-white"
            >
              <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                <path d="M6 6l12 12M18 6 6 18" />
              </svg>
            </button>
          </div>

          {/* סיווג נוכחי */}
          <div className="mt-3 rounded-md border border-pine-700/70 bg-pine-800/70 px-3 py-2">
            {row.category ? (
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="font-bold text-pine-200">סיווג נוכחי:</span>
                <span className="rounded bg-pine-100 px-2 py-0.5 font-bold text-pine-800">{row.category}</span>
                <svg className="w-3.5 h-3.5 text-pine-300" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M19 12H5m6-6-6 6 6 6" />
                </svg>
                <span className="rounded bg-gold-100 px-2 py-0.5 font-bold text-gold-700">{row.subCategory}</span>
                {row.source && (
                  <span className={`ms-auto inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold ${SOURCE_META[row.source].chip}`}>
                    <span className={`h-1.5 w-1.5 rounded-full ${SOURCE_META[row.source].dot}`} />
                    {SOURCE_META[row.source].label} · {row.confidence}%
                  </span>
                )}
              </div>
            ) : (
              <div className="flex items-center gap-2 text-xs font-bold text-gold-300">
                <span className="h-2 w-2 rounded-full bg-gold-400" />
                ללא סיווג — חשבונית זו ממתינה לבדיקה
              </div>
            )}
          </div>
        </header>

        {/* ======= גוף ======= */}
        <div className="thin-scroll flex-1 overflow-y-auto px-5 py-4">
          {!result ? (
            <div className="py-4">
              <div className="flex items-center gap-3 text-sm font-bold text-pine-700">
                <span className="relative flex h-3 w-3">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-pine-400 opacity-75" />
                  <span className="relative inline-flex h-3 w-3 rounded-full bg-pine-500" />
                </span>
                סורק מקורות מידע באינטרנט…
                <Spinner className="w-4 h-4 text-pine-500" />
              </div>
              <div className="mt-4 space-y-3">
                <div className="scan-loading h-5 w-2/3 rounded border border-line/60" />
                <div className="scan-loading h-3.5 w-1/2 rounded border border-line/60" />
                <div className="scan-loading h-16 rounded-md border border-line/60" />
                <div className="scan-loading h-10 rounded-md border border-line/60" />
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {/* תוצאת החיפוש */}
              {result.found ? (
                <motion.article
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.3 }}
                  className="rounded-md border border-line bg-white/70 p-4"
                >
                  <div className="flex items-center gap-2 text-[11px]">
                    <span className="flex h-6 w-6 items-center justify-center rounded-full border border-pine-200 bg-pine-50 text-pine-600">
                      <IconGlobe className="w-3.5 h-3.5" />
                    </span>
                    <span className="font-bold text-ink-soft">תוצאה ראשונה מתוך 12,400 · מקור מהימן</span>
                  </div>
                  <h3 className="mt-2 text-lg font-extrabold leading-6 text-pine-700 underline decoration-pine-300 decoration-2 underline-offset-4">
                    {result.title}
                  </h3>
                  <a
                    href={searchUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    dir="ltr"
                    className="mt-0.5 inline-flex items-center gap-1 text-right text-xs text-good hover:underline"
                  >
                    <span className="truncate">
                      google.com/search?q={encodeURIComponent(row.supplierName).slice(0, 32)}…
                    </span>
                    <svg className="w-3 h-3 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M7 17 17 7M9 7h8v8" />
                    </svg>
                  </a>
                  <p className="mt-2 text-sm leading-6 text-ink">{result.snippet}</p>

                  {tags.length > 0 && (
                    <div className="mt-3 flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] font-bold text-ink-soft">מילות מפתח:</span>
                      {tags.map((t) => (
                        <span
                          key={t}
                          className="rounded-full border border-pine-200 bg-pine-50 px-2.5 py-0.5 text-[11px] font-bold text-pine-700 transition-colors hover:border-pine-400 hover:bg-pine-100"
                        >
                          {t}
                        </span>
                      ))}
                    </div>
                  )}
                </motion.article>
              ) : (
                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="rounded-md border border-warn/40 bg-[#fbeedd] p-4"
                >
                  <div className="flex items-center gap-2 text-sm font-extrabold text-warn">
                    <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M12 3 2.5 20h19L12 3ZM12 10v4m0 3v.5" />
                    </svg>
                    לא נמצא מידע מהימן על הספק
                  </div>
                  <p className="mt-1.5 text-sm leading-6 text-ink">{result.snippet}</p>
                  <p className="mt-2 text-xs text-ink-soft">
                    בחרו קטגוריה ידנית בטבלה — המערכת תלמד אותה לכל החשבוניות של הספק.
                  </p>
                </motion.div>
              )}

              {/* המלצת סיווג */}
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3, delay: 0.08 }}
                className="overflow-hidden rounded-md border border-pine-300/70 bg-pine-50/70"
              >
                <div className="border-b border-pine-200/70 bg-pine-100/60 px-4 py-2 text-[11px] font-extrabold tracking-wide text-pine-700">
                  ⚡ המלצת המנוע לסיווג
                </div>
                <div className="flex flex-wrap items-center gap-2.5 px-4 py-3.5">
                  <span className={`rounded-md px-3 py-1.5 font-display text-2xl leading-7 ${canApply ? "bg-pine-700 text-white" : "bg-line/60 text-ink-soft"}`}>
                    {result.suggestedCat}
                  </span>
                  <svg className="w-5 h-5 text-pine-500" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M19 12H5m6-6-6 6 6 6" />
                  </svg>
                  <span className={`rounded-md px-3 py-1.5 font-display text-2xl leading-7 ${canApply ? "bg-gold-400 text-pine-950" : "bg-line/60 text-ink-soft"}`}>
                    {result.suggestedSub}
                  </span>
                  {sameAsCurrent && (
                    <span className="ms-auto rounded-full border border-pine-300 bg-card px-2.5 py-1 text-[11px] font-bold text-pine-700">
                      ✓ זהה לסיווג הקיים
                    </span>
                  )}
                </div>
                <div className="grid gap-px border-t border-pine-200/70 bg-pine-200/50 sm:grid-cols-2">
                  <div className="bg-card px-4 py-2.5">
                    <div className="text-[11px] font-extrabold text-good">✅ החל — ביטחון 85%</div>
                    <div className="mt-0.5 text-[11px] leading-4 text-ink-soft">לחשבונית זו בלבד · לא נשמר במילון</div>
                  </div>
                  <div className="bg-card px-4 py-2.5">
                    <div className="text-[11px] font-extrabold text-[#2c5aa0]">🧠 למד והחל — ביטחון 100%</div>
                    <div className="mt-0.5 text-[11px] leading-4 text-ink-soft">נשמר במילון ומוחל על כל חשבוניות הספק</div>
                  </div>
                </div>
              </motion.div>
            </div>
          )}
        </div>

        {/* ======= פעולות ======= */}
        <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-line bg-pine-50/70 px-5 py-3.5">
          <button
            onClick={onClose}
            className="rounded-md border border-line bg-card px-4 py-2.5 text-sm font-bold text-ink-soft transition hover:border-pine-300 hover:text-pine-700"
          >
            ❌ בטל
          </button>
          <div className="flex items-center gap-2">
            <button
              onClick={() =>
                result &&
                onApply({ rowId: row.id, category: result.suggestedCat, subCategory: result.suggestedSub, mode: "apply" })
              }
              disabled={!canApply}
              title={!canApply ? "אין הצעה להחלה" : "החלת ההמלצה על חשבונית זו בלבד (85%)"}
              className="rounded-md bg-good px-4 py-2.5 text-sm font-extrabold text-white shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:brightness-110 hover:shadow-md active:translate-y-0 disabled:cursor-not-allowed disabled:opacity-35 disabled:hover:translate-y-0 disabled:hover:shadow-sm"
            >
              ✅ החל
            </button>
            <button
              onClick={() =>
                result &&
                onApply({ rowId: row.id, category: result.suggestedCat, subCategory: result.suggestedSub, mode: "learn" })
              }
              disabled={!canApply}
              title={!canApply ? "אין הצעה לשמירה" : "שמירה במילון הלמידה והחלה על כל השורות (100%)"}
              className="rounded-md bg-[#2c5aa0] px-4 py-2.5 text-sm font-extrabold text-white shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#3568b5] hover:shadow-md active:translate-y-0 disabled:cursor-not-allowed disabled:opacity-35 disabled:hover:translate-y-0 disabled:hover:shadow-sm"
            >
              🧠 למד והחל
            </button>
          </div>
        </footer>
      </motion.div>
    </div>
  );
}
