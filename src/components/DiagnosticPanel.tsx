import { useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  runClassificationTrace,
  fuzzyMatchSupplier,
  type InvoiceRow,
  type LearnedMapping,
  type TraceStep,
  type ClassificationTrace,
} from "../lib/classifier";
import { classifyByVatId, normalizeVatId as normalizeVat, VAT_REGISTRY_SIZE } from "../lib/vatMatcher";
import { EXTERNAL_SOURCES } from "../lib/externalSources";

interface Props {
  rows: InvoiceRow[];
  mappings: Record<string, LearnedMapping>;
}

interface MethodStat {
  key: string;
  label: string;
  count: number;
  color: string;
  note?: string;
}

function IconChevron({ className = "w-4 h-4", open = false }: { className?: string; open?: boolean }) {
  return (
    <svg
      className={`${className} transition-transform duration-300 ${open ? "rotate-180" : ""}`}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="m6 9 6 6 6-6" />
    </svg>
  );
}

function StepBadge({ status }: { status: TraceStep["status"] }) {
  if (status === "success") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-pine-100 px-2 py-0.5 text-[10px] font-bold text-pine-700">
        <svg className="w-3 h-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
          <path d="m4 12.5 5 5L20 6.5" />
        </svg>
        SUCCESS
      </span>
    );
  }
  if (status === "skipped") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-line/60 px-2 py-0.5 text-[10px] font-bold text-ink-soft">
        <svg className="w-3 h-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
          <path d="M5 12h14" />
        </svg>
        דולג
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-[#f9e4e2] px-2 py-0.5 text-[10px] font-bold text-bad">
      <svg className="w-3 h-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round">
        <path d="M6 6l12 12M18 6 6 18" />
      </svg>
      FAILED
    </span>
  );
}

export default function DiagnosticPanel({ rows, mappings }: Props) {
  const [open, setOpen] = useState(false);
  const [supplierInput, setSupplierInput] = useState("");
  const [vatInput, setVatInput] = useState("");
  const [running, setRunning] = useState(false);
  const [trace, setTrace] = useState<ClassificationTrace | null>(null);
  const [steps, setSteps] = useState<TraceStep[]>([]);

  // --- חישוב סטטיסטיקות שיטות הסיווג מהשורות הטעונות ---
  const stats = useMemo(() => {
    const buckets: Record<string, number> = {
      learned: 0,
      vat: 0,
      fuzzy: 0,
      autoRule: 0,
      ai: 0,
      external: 0,
      fileName: 0,
      fileImport: 0,
      manual: 0,
      unclassified: 0,
    };
    for (const r of rows) {
      if (!r.category) {
        buckets.unclassified += 1;
        continue;
      }
      switch (r.source) {
        case "Learned-Manual":
        case "Learned-Manual-Updated":
        case "Learned-Web":
          buckets.learned += 1;
          break;
        case "Manual-Override":
          buckets.manual += 1;
          break;
        case "VAT-Registry":
          buckets.vat += 1;
          break;
        case "Web-Lookup":
          buckets.fuzzy += 1;
          break;
        case "Auto-Rule":
          buckets.autoRule += 1;
          break;
        case "AI-Engine":
          buckets.ai += 1;
          break;
        case "File-Name":
          buckets.fileName += 1;
          break;
        case "File-Import":
          buckets.fileImport += 1;
          break;
        default:
          buckets.unclassified += 1;
      }
    }
    return buckets;
  }, [rows]);

  const methodStats: MethodStat[] = useMemo(
    () => [
      { key: "learned", label: "מילון למידה", count: stats.learned, color: "bg-gold-500", note: "כולל נלמד מהרשת" },
      { key: "manual", label: "עקיפה ידנית", count: stats.manual, color: "bg-[#c06a35]" },
      { key: "vat", label: "התאמת ע.מ.", count: stats.vat, color: "bg-pine-500" },
      { key: "fuzzy", label: "התאמת שם מעורפלת", count: stats.fuzzy, color: "bg-[#4a6db5]" },
      { key: "autoRule", label: "חוק אוטומטי", count: stats.autoRule, color: "bg-pine-400" },
      { key: "ai", label: "סיווג AI", count: stats.ai, color: "bg-[#8e4ba6]" },
      { key: "fileName", label: "שם קובץ", count: stats.fileName, color: "bg-[#33876f]" },
      { key: "fileImport", label: "מהקובץ המקורי", count: stats.fileImport, color: "bg-[#8a826c]" },
      { key: "unclassified", label: "לא סווג", count: stats.unclassified, color: "bg-bad" },
    ],
    [stats],
  );

  const classifiedCount = rows.length - stats.unclassified;
  const maxCount = Math.max(...methodStats.map((m) => m.count), 1);

  // --- בדיקת סיווג אינטראקטיבית ---
  const handleTest = async () => {
    const supplier = supplierInput.trim();
    if (!supplier || running) return;
    setRunning(true);
    setTrace(null);
    setSteps([]);
    const result = await runClassificationTrace({
      supplier,
      vatId: vatInput.trim() || undefined,
      mappings,
      onStep: (step) => {
        setSteps((prev) => [...prev, step]);
      },
    });
    setTrace(result);
    setRunning(false);
  };

  // --- בדיקות מהירות של שיטות בודדות (להצגה מיידית ללא הרצה מלאה) ---
  const quickChecks = useMemo(() => {
    const supplier = supplierInput.trim();
    if (!supplier) return null;
    const vat = normalizeVat(vatInput);
    const fuzzy = fuzzyMatchSupplier(supplier);
    return {
      fuzzyHit: fuzzy ? fuzzy.key : null,
      vatHit: vat ? classifyByVatId(vat) : null,
    };
  }, [supplierInput, vatInput]);

  return (
    <section>
      <div className="overflow-hidden rounded-lg border border-line bg-card shadow-card">
        {/* כותרת מתקפלת */}
        <button
          onClick={() => setOpen((o) => !o)}
          className="flex w-full items-center justify-between gap-3 px-5 py-3.5 transition-colors hover:bg-pine-50/60"
          aria-expanded={open}
        >
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-md border border-line bg-pine-900 text-gold-300">
              <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 20v-6M6 20V10M18 20V4" />
              </svg>
            </span>
            <div className="text-right">
              <div className="font-display text-2xl leading-7 text-pine-800">דיאגנוסטיקת סיווג</div>
              <div className="text-[11px] text-ink-soft">
                {rows.length} שורות · {classifiedCount} סווגו · {stats.unclassified} ממתינות · לוגים מפורטים בקונסול
              </div>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <div className="hidden items-center gap-1.5 sm:flex">
              <span className="h-2 w-2 rounded-full bg-pine-500" />
              <span className="text-[11px] font-bold text-pine-700">מנוע פעיל</span>
            </div>
            <IconChevron open={open} className="w-5 h-5 text-pine-600" />
          </div>
        </button>

        <AnimatePresence initial={false}>
          {open && (
            <motion.div
              key="diag-body"
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.35, ease: [0.2, 0.8, 0.3, 1] }}
              className="overflow-hidden"
            >
              <div className="grid gap-6 border-t border-line px-5 py-5 lg:grid-cols-2">
                {/* ======== טור 1: סטטיסטיקות שיטות + מקורות חיצוניים ======== */}
                <div className="space-y-6">
                  <div>
                    <h3 className="mb-3 flex items-center gap-2 text-sm font-extrabold text-pine-800">
                      <span className="h-1.5 w-1.5 rounded-full bg-gold-500" />
                      פילוח לפי שיטת סיווג
                    </h3>
                    <div className="space-y-2">
                      {methodStats.map((m, i) => (
                        <motion.div
                          key={m.key}
                          initial={{ opacity: 0, x: 12 }}
                          animate={{ opacity: 1, x: 0 }}
                          transition={{ delay: i * 0.04, duration: 0.3 }}
                          className="flex items-center gap-3"
                        >
                          <div className="w-36 shrink-0">
                            <div className="text-xs font-bold text-ink">{m.label}</div>
                            {m.note && <div className="text-[10px] text-ink-soft">{m.note}</div>}
                          </div>
                          <div className="h-5 flex-1 overflow-hidden rounded-full bg-pine-50">
                            <motion.div
                              className={`h-full rounded-full ${m.color}`}
                              initial={{ width: 0 }}
                              animate={{ width: `${Math.max((m.count / maxCount) * 100, m.count > 0 ? 4 : 0)}%` }}
                              transition={{ delay: 0.1 + i * 0.04, duration: 0.5, ease: "easeOut" }}
                            />
                          </div>
                          <div className="w-10 shrink-0 text-left font-display text-xl leading-6 text-pine-700 tabular-nums">
                            {m.count}
                          </div>
                        </motion.div>
                      ))}
                    </div>
                  </div>

                  <div>
                    <h3 className="mb-3 flex items-center gap-2 text-sm font-extrabold text-pine-800">
                      <span className="h-1.5 w-1.5 rounded-full bg-gold-500" />
                      מקורות מידע חיצוניים
                    </h3>
                    <div className="space-y-1.5">
                      {EXTERNAL_SOURCES.slice(0, 5).map((s) => (
                        <div
                          key={s.id}
                          className="flex items-center justify-between gap-3 rounded-md border border-line/70 bg-card/60 px-3 py-2"
                        >
                          <div className="flex items-center gap-2">
                            <span
                              className={`h-2 w-2 rounded-full ${
                                s.status === "live" ? "bg-good" : s.status === "simulated" ? "bg-gold-500" : "bg-line"
                              }`}
                            />
                            <span className="text-xs font-bold text-ink">{s.name}</span>
                          </div>
                          <span className="text-[10px] text-ink-soft">
                            {s.status === "live" ? "פעיל" : s.status === "simulated" ? "מדומה" : "בתכנון"} · {s.cost}
                          </span>
                        </div>
                      ))}
                      <p className="pt-1 text-[10px] leading-4 text-ink-soft">
                        מרשם ע.מ. מכיל {VAT_REGISTRY_SIZE} מזהים · מקורות חיצוניים משמשים להעשרת פרופיל ספק במודאל החיפוש
                      </p>
                    </div>
                  </div>
                </div>

                {/* ======== טור 2: בדיקת סיווג ======== */}
                <div>
                  <h3 className="mb-3 flex items-center gap-2 text-sm font-extrabold text-pine-800">
                    <span className="h-1.5 w-1.5 rounded-full bg-gold-500" />
                    בדיקת סיווג — הרצת כל השיטות צעד־אחר־צעד
                  </h3>

                  <div className="space-y-2.5 rounded-lg border border-line bg-pine-50/40 p-4">
                    <div className="grid gap-2.5 sm:grid-cols-[1fr_140px]">
                      <label className="block">
                        <span className="mb-1 block text-[11px] font-bold text-ink-soft">שם ספק לבדיקה</span>
                        <input
                          value={supplierInput}
                          onChange={(e) => setSupplierInput(e.target.value)}
                          placeholder='לדוגמה: "סונול בע״מ" או "מוסך לא מוכר"'
                          className="w-full rounded-md border border-line bg-card px-3 py-2 text-sm outline-none transition focus:border-pine-400 focus:ring-2 focus:ring-pine-200"
                          onKeyDown={(e) => {
                            if (e.key === "Enter") void handleTest();
                          }}
                        />
                      </label>
                      <label className="block">
                        <span className="mb-1 block text-[11px] font-bold text-ink-soft">ע.מ. (אופציונלי)</span>
                        <input
                          value={vatInput}
                          onChange={(e) => setVatInput(e.target.value)}
                          placeholder="512408339"
                          dir="ltr"
                          className="w-full rounded-md border border-line bg-card px-3 py-2 text-left font-mono text-sm outline-none transition focus:border-pine-400 focus:ring-2 focus:ring-pine-200"
                          onKeyDown={(e) => {
                            if (e.key === "Enter") void handleTest();
                          }}
                        />
                      </label>
                    </div>
                    <button
                      onClick={() => void handleTest()}
                      disabled={!supplierInput.trim() || running}
                      className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-pine-600 px-4 py-2.5 text-sm font-extrabold text-white shadow-sm transition hover:-translate-y-0.5 hover:bg-pine-500 hover:shadow-md active:translate-y-0 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:translate-y-0"
                    >
                      {running ? (
                        <>
                          <svg className="anim-spin w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
                            <path d="M12 3a9 9 0 1 0 9 9" />
                          </svg>
                          מריץ את כל השיטות…
                        </>
                      ) : (
                        <>
                          <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
                            <path d="M5 3v14l5-4h9V3H5Z" />
                          </svg>
                          בדיקת סיווג
                        </>
                      )}
                    </button>

                    {quickChecks && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {quickChecks.fuzzyHit && (
                          <span className="rounded-full bg-[#e3e9f5] px-2 py-0.5 text-[10px] font-bold text-[#2c4a8a]">
                            התאמה מעורפלת במאגר: {quickChecks.fuzzyHit}
                          </span>
                        )}
                        {quickChecks.vatHit ? (
                          <span className="rounded-full bg-pine-100 px-2 py-0.5 text-[10px] font-bold text-pine-700">
                            ע.מ. זוהה: {quickChecks.vatHit.supplierName}
                          </span>
                        ) : (
                          vatInput.trim() && (
                            <span className="rounded-full bg-line/60 px-2 py-0.5 text-[10px] font-bold text-ink-soft">
                              ע.מ. לא נמצא במרשם
                            </span>
                          )
                        )}
                      </div>
                    )}
                  </div>

                  {/* תוצאות צעד־אחר־צעד */}
                  {steps.length > 0 && (
                    <div className="mt-4 space-y-2">
                      <AnimatePresence>
                        {steps.map((step, i) => (
                          <motion.div
                            key={`${step.method}-${i}`}
                            initial={{ opacity: 0, y: 8 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ duration: 0.25 }}
                            className={`rounded-md border p-3 ${
                              step.status === "success"
                                ? "border-pine-300 bg-pine-50/70"
                                : step.status === "skipped"
                                  ? "border-line/70 bg-card/50"
                                  : "border-line bg-card"
                            }`}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-2">
                                <span className="font-display text-lg leading-5 text-pine-800">{i + 1}.</span>
                                <span className="text-sm font-extrabold text-ink">{step.method}</span>
                                <StepBadge status={step.status} />
                              </div>
                              <span className="font-mono text-[10px] text-ink-soft tabular-nums">{step.durationMs}ms</span>
                            </div>
                            <p className="mt-1 text-[11px] leading-4 text-ink-soft">{step.detail}</p>
                            {step.result && (
                              <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                                <span className="rounded bg-pine-700 px-2 py-0.5 text-[10px] font-bold text-pine-50">
                                  {step.result.category}
                                </span>
                                <span className="text-[10px] text-gold-600">‹</span>
                                <span className="rounded bg-gold-400 px-2 py-0.5 text-[10px] font-bold text-pine-950">
                                  {step.result.subCategory}
                                </span>
                                <span className="text-[10px] font-bold text-pine-600 tabular-nums">
                                  ביטחון {step.result.confidence}% · {step.result.source}
                                </span>
                              </div>
                            )}
                          </motion.div>
                        ))}
                      </AnimatePresence>

                      {trace && (
                        <motion.div
                          initial={{ opacity: 0, scale: 0.97 }}
                          animate={{ opacity: 1, scale: 1 }}
                          transition={{ delay: 0.15, duration: 0.3 }}
                          className={`rounded-md border-2 p-3 ${
                            trace.final ? "border-pine-500 bg-pine-50" : "border-bad/50 bg-[#f9e4e2]/60"
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-xs font-extrabold text-pine-800">החלטה סופית</span>
                            <span className="font-mono text-[10px] text-ink-soft tabular-nums">סה״כ {trace.totalMs}ms</span>
                          </div>
                          {trace.final ? (
                            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                              <span className="rounded bg-pine-700 px-2.5 py-1 text-xs font-bold text-pine-50">
                                {trace.final.category}
                              </span>
                              <span className="text-xs text-gold-600">‹</span>
                              <span className="rounded bg-gold-400 px-2.5 py-1 text-xs font-bold text-pine-950">
                                {trace.final.subCategory}
                              </span>
                              <span className="text-xs font-bold text-pine-700 tabular-nums">
                                ביטחון {trace.final.confidence}% · מקור {trace.final.source}
                              </span>
                            </div>
                          ) : (
                            <p className="mt-1 text-[11px] font-bold text-bad">
                              אף שיטה לא הכריעה — נדרשת בחירה ידנית. נסה להוסיף ע.מ. או שם קובץ.
                            </p>
                          )}
                        </motion.div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </section>
  );
}
