import { useEffect, useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  SOURCE_META,
  formatAmount,
  getWebSearchResult,
  type InvoiceRow,
} from "../lib/classifier";
import {
  classifyWithAI,
  AI_SOURCE_NAMES_HE,
  type AIClassificationResult,
} from "../lib/aiClassifier";
import {
  lookupExternalSources,
  getSourceDef,
  QUERYABLE_SOURCE_IDS,
  type SourceLookupResult,
  type BusinessProfile,
} from "../lib/externalSources";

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
  /** חשבוניות מסווגות בעבר של אותו ספק — משמשות את מנוע ה־AI לזיהוי דפוסי עבר */
  history?: Array<{ category: string; subCategory: string }>;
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

export default function WebSearchModal({ row, history, onClose, onApply }: Props) {
  const [phase, setPhase] = useState<"loading" | "done">("loading");
  const [aiPhase, setAiPhase] = useState<"loading" | "done">("loading");
  const [aiRes, setAiRes] = useState<AIClassificationResult | null>(null);

  useEffect(() => {
    setPhase("loading");
    const t = window.setTimeout(() => setPhase("done"), 450);
    return () => window.clearTimeout(t);
  }, [row?.id]);

  // מנוע ה־AI נאסף במקביל לתוצאת הרשת
  useEffect(() => {
    if (!row) return;
    let cancelled = false;
    setAiPhase("loading");
    setAiRes(null);
    (async () => {
      const res = await classifyWithAI({
        supplierName: row.supplierName,
        vatId: row.vatId || undefined,
        amount: row.totalWithVat,
        invoiceNumber: row.invoiceNumber,
        fileName: row.fileName,
        emailSubject: row.emailSubject,
        clientName: row.clientName,
        historicalInvoices: history,
      });
      if (!cancelled) {
        setAiRes(res);
        setAiPhase("done");
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [row?.id]);

  // סריקת מקורות מידע חיצוניים — רשם החברות, מאגר העוסקים, Google Places, BDI, OpenCorporates
  const [srcResults, setSrcResults] = useState<SourceLookupResult[]>([]);
  const [srcProfile, setSrcProfile] = useState<BusinessProfile | null>(null);
  const [srcPhase, setSrcPhase] = useState<"loading" | "done">("loading");

  useEffect(() => {
    if (!row) return;
    let cancelled = false;
    setSrcResults([]);
    setSrcProfile(null);
    setSrcPhase("loading");
    (async () => {
      const { results, profile } = await lookupExternalSources(
        row.supplierName,
        row.vatId || undefined,
        (r) => {
          if (!cancelled) setSrcResults((prev) => [...prev, r]);
        },
      );
      if (!cancelled) {
        setSrcProfile(profile);
        setSrcPhase("done");
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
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

  const applyAi = () => {
    if (!aiRes || aiRes.confidence <= 0) return;
    onApply({
      rowId: row.id,
      supplier: row.supplierName,
      category: aiRes.category,
      subCategory: aiRes.subCategory,
      confidence: Math.min(aiRes.confidence, 90),
      learn: false,
    });
  };

  const aiDiffersFromWeb =
    aiPhase === "done" &&
    aiRes !== null &&
    aiRes.confidence > 0 &&
    (aiRes.category !== result.suggestedCat || aiRes.subCategory !== result.suggestedSub);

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
                  {result.matchedAlias && result.matchedAlias !== row.supplierName && (
                    <div className="mt-1.5 inline-flex items-center gap-1 rounded-full border border-gold-400 bg-gold-100 px-2 py-0.5 text-[10px] font-bold text-gold-700">
                      🔎 זוהה לפי שם דומה: {result.matchedAlias}
                    </div>
                  )}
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

                {/* המלצת מנוע הסיווג (רשת) */}
                <div className="rounded-md border-2 border-gold-400 bg-gold-100/60 p-4">
                  <div className="flex items-center gap-2 text-[11px] font-extrabold tracking-wide text-gold-700">
                    <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M12 2 15 9l7 .8-5.2 4.7 1.5 7L12 17.8 5.7 21.5l1.5-7L2 9.8 9 9l3-7Z" />
                    </svg>
                    המלצה מהרשת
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

            {/* ======== פאנל מנוע ה־AI ======== */}
            <div className="mt-4">
              {aiPhase === "loading" ? (
                <div className="space-y-2">
                  <div className="flex items-center gap-2 text-xs font-extrabold text-[#6d3a80]">
                    <Spinner className="w-3.5 h-3.5" />
                    ✨ מנוע ה־AI אוסף אותות — שם ספק, סכום, עבר, שם קובץ, הקשר מייל…
                  </div>
                  <div className="scan-loading h-16 rounded-md border border-[#d9c2e2]/70" />
                </div>
              ) : aiRes && aiRes.confidence > 0 ? (
                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.3 }}
                  className="rounded-md border-2 border-[#8e4ba6]/50 bg-[#f7eef9] p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-[11px] font-extrabold tracking-wide text-[#6d3a80]">
                      <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M12 3.5 13.8 8.7 19 10.5l-5.2 1.8L12 17.5l-1.8-5.2L5 10.5l5.2-1.8L12 3.5Z" />
                        <path d="M19 3.5v3M17.5 5h3" />
                      </svg>
                      מנוע ה־AI · הצבעה רב־אותות
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {aiRes.sources.map((s) => (
                        <span key={s} className="rounded-full bg-[#8e4ba6] px-2 py-0.5 text-[10px] font-extrabold text-white">
                          {AI_SOURCE_NAMES_HE[s] ?? s}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <span className="rounded bg-[#6d3a80] px-2.5 py-1 text-sm font-extrabold text-white">{aiRes.category}</span>
                    <svg className="w-4 h-4 text-[#8e4ba6]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M19 12H5m6-6-6 6 6 6" />
                    </svg>
                    <span className="rounded bg-[#d9c2e2] px-2.5 py-1 text-sm font-extrabold text-[#4a2658]">{aiRes.subCategory}</span>
                    <span className="rounded-full border border-[#8e4ba6]/50 bg-card px-2 py-0.5 text-xs font-extrabold text-[#6d3a80] tabular-nums">
                      ביטחון {Math.min(aiRes.confidence, 90)}%
                    </span>
                  </div>

                  <p className="mt-2 text-[11px] leading-4 text-[#4a2658]/90">{aiRes.reasoning}</p>

                  {/* פירוט אותות */}
                  <div className="mt-2.5 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                    {aiRes.signalDetails.map((sig) => (
                      <div
                        key={sig.name}
                        className={`flex items-center justify-between gap-2 rounded border px-2 py-1 text-[10px] ${
                          sig.votedFor
                            ? "border-[#8e4ba6]/40 bg-card/80 text-[#4a2658]"
                            : "border-line bg-card/40 text-ink-soft"
                        }`}
                      >
                        <span className="font-extrabold">{sig.nameHe}</span>
                        <span className="tabular-nums opacity-70">{Math.round(sig.weight * 100)}%</span>
                        <span className={`min-w-0 flex-1 truncate text-left font-bold ${sig.votedFor ? "" : "opacity-50"}`}>
                          {sig.votedFor ?? "לא הופעל"}
                        </span>
                      </div>
                    ))}
                  </div>

                  {aiDiffersFromWeb && (
                    <div className="mt-2 rounded border border-warn/40 bg-[#fbeedd] px-2 py-1 text-[10px] font-bold text-warn">
                      ⚡ המלצת ה־AI שונה מהמלצת הרשת — שווה לבדוק את שתי ההמלצות
                    </div>
                  )}

                  <div className="mt-3 flex items-center justify-end gap-2">
                    <button
                      onClick={applyAi}
                      className="rounded-md bg-[#6d3a80] px-4 py-1.5 text-xs font-extrabold text-white shadow-sm transition hover:-translate-y-0.5 hover:bg-[#7d4792] hover:shadow-md active:translate-y-0"
                    >
                      ✨ החל המלצת AI ({Math.min(aiRes.confidence, 90)}%)
                    </button>
                  </div>
                </motion.div>
              ) : (
                <div className="rounded-md border border-dashed border-line bg-card/60 px-3 py-2 text-center text-[11px] text-ink-soft">
                  ✨ מנוע ה־AI: לא נמצאו די אותות לסיווג — מומלץ לבחור ידנית
                </div>
              )}
            </div>

            {/* רשת מקורות מידע חיצוניים — סריקה חיה */}
            <div className="mt-4 border-t border-dashed border-line pt-3">
              <div className="mb-2 flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-[10px] font-extrabold tracking-wide text-ink-soft">
                  <svg className="w-3 h-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="12" cy="12" r="9" />
                    <path d="M3 12h18M12 3c2.5 2.6 3.8 5.7 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.7-3.8-9S9.5 5.6 12 3Z" />
                  </svg>
                  רשת מקורות מידע חיצוניים
                </div>
                <span className="font-display text-base text-pine-500 tabular-nums">
                  {srcPhase === "loading"
                    ? `סורק ${srcResults.length}/${QUERYABLE_SOURCE_IDS.length}…`
                    : `${srcResults.filter((r) => r.status === "found").length} מתוך ${QUERYABLE_SOURCE_IDS.length} מקורות מצאו מידע`}
                </span>
              </div>

              <ul className="space-y-1">
                {QUERYABLE_SOURCE_IDS.map((id, idx) => {
                  const def = getSourceDef(id);
                  const res = srcResults.find((r) => r.sourceId === id);
                  const isScanning = srcPhase === "loading" && !res;
                  if (!def) return null;
                  return (
                    <motion.li
                      key={id}
                      initial={{ opacity: 0, x: -8 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: idx * 0.06, duration: 0.2 }}
                      className={`flex items-start gap-2 rounded-md border px-2.5 py-1.5 transition-colors ${
                        res?.status === "found"
                          ? "border-pine-200 bg-pine-50/70"
                          : "border-line/70 bg-card/60"
                      }`}
                    >
                      <span className="mt-0.5 shrink-0">
                        {isScanning ? (
                          <Spinner className="w-3.5 h-3.5 text-pine-500" />
                        ) : res?.status === "found" ? (
                          <svg className="w-3.5 h-3.5 text-good" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                            <path d="m4 12.5 5 5L20 6.5" />
                          </svg>
                        ) : (
                          <svg className="w-3.5 h-3.5 text-line" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round">
                            <path d="M5 12h14" />
                          </svg>
                        )}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <a
                            href={def.url}
                            target="_blank"
                            rel="noreferrer"
                            className="text-[11px] font-extrabold text-pine-700 underline-offset-2 hover:underline"
                          >
                            {def.name}
                          </a>
                          <span className="rounded-full border border-line bg-card px-1.5 text-[9px] font-bold text-ink-soft">
                            {def.status === "live" ? "מקוון" : def.status === "simulated" ? "מדומה" : "מתוכנן"} · {def.cost}
                          </span>
                        </div>
                        <div className="text-[10px] leading-4 text-ink-soft">
                          {isScanning ? "שולף נתונים…" : res ? res.detail : def.fields.slice(0, 2).join(" · ")}
                        </div>
                      </div>
                    </motion.li>
                  );
                })}
              </ul>

              {/* פרופיל עסקי משולב */}
              {srcPhase === "done" && srcProfile && Object.keys(srcProfile).length > 0 && (
                <motion.div
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.25 }}
                  className="mt-2 rounded-md border-2 border-pine-300 bg-pine-50/70 p-3"
                >
                  <div className="mb-1.5 text-[10px] font-extrabold tracking-wide text-pine-700">
                    פרופיל עסקי משולב מהמקורות החיצוניים
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {srcProfile.legalStatus && (
                      <span className="rounded-full border border-pine-300 bg-card px-2 py-0.5 text-[10px] font-bold text-pine-800">
                        סטטוס: {srcProfile.legalStatus}
                      </span>
                    )}
                    {srcProfile.businessType && (
                      <span className="rounded-full border border-pine-300 bg-card px-2 py-0.5 text-[10px] font-bold text-pine-800">
                        {srcProfile.businessType}
                      </span>
                    )}
                    {srcProfile.registrationYear && (
                      <span className="rounded-full border border-pine-300 bg-card px-2 py-0.5 text-[10px] font-bold text-pine-800">
                        נרשמה {srcProfile.registrationYear}
                      </span>
                    )}
                    {srcProfile.placesType && (
                      <span className="rounded-full border border-gold-400 bg-gold-100 px-2 py-0.5 text-[10px] font-bold text-gold-700">
                        Google: {srcProfile.placesType}
                      </span>
                    )}
                    {srcProfile.creditGrade && (
                      <span className="rounded-full border border-[#bccbe8] bg-[#e3e9f5] px-2 py-0.5 text-[10px] font-bold text-[#2c4a8a]">
                        BDI: דירוג {srcProfile.creditGrade}
                      </span>
                    )}
                    {srcProfile.jurisdiction && (
                      <span className="rounded-full border border-line bg-card px-2 py-0.5 text-[10px] font-bold text-ink-soft" dir="ltr">
                        {srcProfile.jurisdiction}
                      </span>
                    )}
                    {srcProfile.industryCode && (
                      <span
                        className="rounded-full border-2 border-pine-600 bg-pine-700 px-2 py-0.5 font-mono text-[10px] font-extrabold text-pine-50"
                        title={srcProfile.industryCode.label}
                      >
                        {srcProfile.industryCode.code} · {srcProfile.industryCode.label}
                      </span>
                    )}
                  </div>
                  {srcProfile.activity && (
                    <div className="mt-1.5 text-[10px] leading-4 text-ink-soft">
                      פעילות עיקרית: {srcProfile.activity}
                    </div>
                  )}
                </motion.div>
              )}
            </div>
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
