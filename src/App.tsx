import { useCallback, useMemo, useRef, useState } from "react";
import InvoiceTable from "./components/InvoiceTable";
import LearnedDrawer from "./components/LearnedDrawer";
import BulkReviewModal, { type BulkApplyPayload } from "./components/BulkReviewModal";
import { buildSeedRows } from "./lib/data";
import {
  classifyRow,
  loadMappings,
  saveMappings,
  clearMappings,
  formatILS,
  formatAmount,
  type InvoiceRow,
  type LearnedMapping,
} from "./lib/classifier";

/* ---------------- טוסטים ---------------- */

interface Toast {
  id: number;
  kind: "ok" | "warn";
  text: string;
}

function ToastStack({ toasts }: { toasts: Toast[] }) {
  return (
    <div className="pointer-events-none fixed bottom-5 left-5 z-[70] flex w-80 flex-col gap-2">
      {toasts.map((t) => (
        <div
          key={t.id}
          className={`anim-toast pointer-events-auto flex items-start gap-2.5 rounded-md border px-3.5 py-3 text-sm font-bold shadow-pop ${
            t.kind === "ok"
              ? "border-pine-300 bg-pine-800 text-pine-50"
              : "border-gold-500/40 bg-[#3a2f14] text-gold-100"
          }`}
        >
          <span className="mt-0.5 shrink-0">
            {t.kind === "ok" ? (
              <svg className="w-4 h-4 text-pine-300" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="9" />
                <path d="m8.5 12.5 2.5 2.5 5-5.5" />
              </svg>
            ) : (
              <svg className="w-4 h-4 text-gold-300" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 3 2.5 20h19L12 3ZM12 10v4m0 3v.5" />
              </svg>
            )}
          </span>
          <span className="leading-5">{t.text}</span>
        </div>
      ))}
    </div>
  );
}

/* ---------------- אפליקציה ---------------- */

export default function App() {
  const [mappings, setMappings] = useState<Record<string, LearnedMapping>>(() => loadMappings());
  const [rows, setRows] = useState<InvoiceRow[]>(() => {
    const m = loadMappings();
    return buildSeedRows().map((r) => ({ ...r, ...classifyRow(r.supplierName, m) }));
  });
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkRunning, setBulkRunning] = useState(false);
  const [flashIds, setFlashIds] = useState<Set<string>>(new Set());
  const [toasts, setToasts] = useState<Toast[]>([]);
  const flashTimer = useRef<number | null>(null);
  const toastId = useRef(0);

  const pushToast = useCallback((kind: Toast["kind"], text: string) => {
    const id = ++toastId.current;
    setToasts((prev) => [...prev.slice(-2), { id, kind, text }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4200);
  }, []);

  const flash = useCallback((ids: string[]) => {
    setFlashIds(new Set(ids));
    if (flashTimer.current) window.clearTimeout(flashTimer.current);
    flashTimer.current = window.setTimeout(() => setFlashIds(new Set()), 1500);
  }, []);

  /* ---------- מדדי KPI ---------- */

  const kpi = useMemo(() => {
    const total = rows.length;
    const classified = rows.filter((r) => r.source !== null).length;
    return {
      total,
      autoPct: total ? Math.round((classified / total) * 100) : 0,
      redFlags: rows.filter((r) => r.confidence < 60).length,
      learnedCount: Object.keys(mappings).length,
      unclassified: rows.filter((r) => !r.category).length,
      ilsSum: rows.filter((r) => r.currency === "ILS").reduce((a, r) => a + r.totalWithVat, 0),
      fxSum: rows.filter((r) => r.currency !== "ILS").reduce((a, r) => a + r.totalWithVat, 0),
    };
  }, [rows, mappings]);

  /* ---------- לולאת הלמידה ---------- */

  /** שינוי ידני בטבלה → שמירה במילון + הפצה לכל חשבוניות הספק */
  const handleClassify = useCallback(
    (rowId: string, category: string, subCategory: string) => {
      const row = rows.find((r) => r.id === rowId);
      if (!row) return;
      const supplier = row.supplierName;

      // בחירה ריקה = ביטול למידה והחזרה לסיווג המקורי
      if (!category) {
        if (mappings[supplier]) {
          const next = { ...mappings };
          delete next[supplier];
          saveMappings(next);
          setMappings(next);
          const affectedIds = rows.filter((r) => r.supplierName === supplier).map((r) => r.id);
          setRows((prev) =>
            prev.map((r) => (r.supplierName === supplier ? { ...r, ...classifyRow(supplier, next) } : r)),
          );
          flash(affectedIds);
          pushToast("warn", `הסיווג של "${supplier}" בוטל — החשבוניות הושבו לסיווג החוקים`);
        }
        return;
      }

      if (row.category === category && row.subCategory === subCategory) return;

      const mapping: LearnedMapping = {
        category,
        subCategory,
        source: "Learned-Manual",
        updatedAt: new Date().toISOString(),
      };
      const next = { ...mappings, [supplier]: mapping };
      saveMappings(next);
      setMappings(next);

      const affectedIds = rows.filter((r) => r.supplierName === supplier).map((r) => r.id);
      setRows((prev) =>
        prev.map((r) =>
          r.supplierName === supplier
            ? { ...r, category, subCategory, confidence: 100, source: "Learned-Manual" }
            : r,
        ),
      );
      flash(affectedIds);
      pushToast("ok", `"${supplier}" נשמר במילון הלמידה · עודכנו ${affectedIds.length} חשבוניות ל־100%`);
    },
    [rows, mappings, flash, pushToast],
  );

  /** מחיקת מיפוי מהמגירה → השבת השורות המושפעות לסיווג המקורי */
  const handleDeleteMapping = useCallback(
    (supplier: string) => {
      const next = { ...mappings };
      delete next[supplier];
      saveMappings(next);
      setMappings(next);
      const affectedIds = rows.filter((r) => r.supplierName === supplier).map((r) => r.id);
      setRows((prev) =>
        prev.map((r) => (r.supplierName === supplier ? { ...r, ...classifyRow(supplier, next) } : r)),
      );
      flash(affectedIds);
      pushToast("warn", `המיפוי של "${supplier}" נמחק — ${affectedIds.length} חשבוניות הושבו לסיווג המקורי`);
    },
    [mappings, rows, flash, pushToast],
  );

  /* ---------- סיווג המוני ---------- */

  const bulkTargets = useMemo(() => rows.filter((r) => !r.category), [rows]);

  const handleBulkApply = useCallback(
    (payload: BulkApplyPayload[]) => {
      setRows((prev) =>
        prev.map((r) => {
          const hit = payload.find((p) => p.rowIds.includes(r.id));
          return hit
            ? {
                ...r,
                category: hit.category,
                subCategory: hit.subCategory,
                confidence: hit.confidence,
                source: hit.source,
              }
            : r;
        }),
      );
      const next = { ...mappings };
      const now = new Date().toISOString();
      payload.forEach((p) => {
        next[p.supplier] = {
          category: p.category,
          subCategory: p.subCategory,
          source: p.source,
          updatedAt: now,
        };
      });
      saveMappings(next);
      setMappings(next);
      flash(payload.flatMap((p) => p.rowIds));
      pushToast("ok", `יושמו ${payload.length} סיווגים מהאינטרנט · הספקים נשמרו במילון הלמידה`);
      setBulkOpen(false);
      setBulkRunning(false);
    },
    [mappings, flash, pushToast],
  );

  const handleReset = useCallback(() => {
    clearMappings();
    setMappings({});
    setRows(buildSeedRows().map((r) => ({ ...r, ...classifyRow(r.supplierName, {}) })));
    pushToast("warn", "מילון הלמידה אופס — כל הסיווגים נגזרו מחדש מהחוקים האוטומטיים");
  }, [pushToast]);

  /* ---------- רינדור ---------- */

  return (
    <div className="min-h-screen">
      {/* ======= כותרת עליונה ======= */}
      <header className="relative overflow-hidden bg-pine-950 text-white">
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.35]"
          style={{
            backgroundImage:
              "radial-gradient(rgba(232, 201, 106, 0.16) 1px, transparent 1.5px), repeating-linear-gradient(45deg, rgba(255,255,255,0.02) 0 10px, transparent 10px 20px)",
            backgroundSize: "26px 26px, auto",
          }}
        />
        <div className="pointer-events-none absolute -left-24 top-0 h-64 w-64 rounded-full bg-pine-600/25 blur-3xl" />
        <div className="relative mx-auto flex max-w-[1440px] flex-wrap items-end justify-between gap-x-6 gap-y-4 px-4 py-6 sm:px-6">
          <div className="anim-rise">
            <div className="flex items-center gap-2 text-[11px] font-bold tracking-[0.2em] text-gold-300">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-pine-400 opacity-75" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-pine-300" />
              </span>
              יומן קליטה · חשבונאות ספקים · מנוע פעיל
            </div>
            <h1 className="mt-1 font-display text-5xl leading-[0.95] sm:text-6xl">
              מסווג החשבוניות
            </h1>
            <p className="mt-1.5 max-w-xl text-sm leading-6 text-pine-200">
              קליטת קבצי חשבוניות, סיווג אוטומטי לפי חוקים, חיפוש ספקים באינטרנט ולמידה מתמשכת —
              כל עריכה נשמרת במילון ומשפרת את הסיווג הבא.
            </p>
          </div>

          <div className="anim-rise flex flex-wrap items-center gap-2" style={{ animationDelay: "0.08s" }}>
            <button
              onClick={() => setDrawerOpen(true)}
              className="inline-flex items-center gap-2 rounded-md bg-gold-400 px-4 py-2.5 text-sm font-extrabold text-pine-950 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:bg-gold-300 hover:shadow-lg active:translate-y-0"
            >
              <span>🧠</span>
              מילון למידה
              <span className="rounded-full bg-pine-950/15 px-2 font-display text-lg leading-6">
                {kpi.learnedCount}
              </span>
            </button>
            <button
              onClick={() => {
                if (kpi.unclassified === 0) return;
                setBulkOpen(true);
                setBulkRunning(true);
              }}
              disabled={kpi.unclassified === 0 || bulkRunning}
              title={kpi.unclassified === 0 ? "אין חשבוניות ללא סיווג" : `סריקת ${kpi.unclassified} חשבוניות לא מסווגות`}
              className="inline-flex items-center gap-2 rounded-md bg-pine-500 px-4 py-2.5 text-sm font-extrabold text-white shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:bg-pine-400 hover:shadow-lg active:translate-y-0 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:translate-y-0 disabled:hover:shadow-sm"
            >
              {bulkRunning ? (
                <svg className="anim-spin w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
                  <path d="M12 3a9 9 0 1 0 9 9" />
                </svg>
              ) : (
                <span>🔍</span>
              )}
              סיווג המוני באינטרנט
              <span className="rounded-full bg-pine-950/25 px-2 font-display text-lg leading-6">
                {kpi.unclassified}
              </span>
            </button>
            <button
              onClick={handleReset}
              title="איפוס מילון הלמידה וסיווג מחדש"
              className="rounded-md border border-pine-700 px-3 py-2.5 text-xs font-bold text-pine-200 transition hover:border-pine-500 hover:bg-pine-800 hover:text-white"
            >
              איפוס מילון
            </button>
          </div>
        </div>
      </header>

      {/* ======= פס מדדים ======= */}
      <div className="mx-auto max-w-[1440px] px-4 sm:px-6">
        <section
          className="anim-rise relative z-10 -mt-1 grid grid-cols-2 overflow-hidden rounded-lg border border-line bg-card shadow-card lg:grid-cols-4"
          style={{ animationDelay: "0.1s" }}
        >
          {/* אחוז סיווג אוטומטי */}
          <div className="border-b border-line px-5 py-4 lg:border-b-0 lg:border-s lg:first:border-s-0">
            <div className="text-[11px] font-bold tracking-wide text-ink-soft">% סיווג אוטומטי</div>
            <div key={kpi.autoPct} className="anim-pop font-display text-5xl leading-[1.05] text-pine-700 tabular-nums">
              {kpi.autoPct}
              <span className="text-2xl text-pine-400">%</span>
            </div>
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-line/70">
              <div
                className="conf-bar h-full rounded-full bg-pine-500 transition-all duration-700"
                style={{ width: `${kpi.autoPct}%` }}
              />
            </div>
            <div className="mt-1.5 text-[11px] text-ink-soft">
              {rows.filter((r) => r.source).length} מתוך {kpi.total} חשבוניות
            </div>
          </div>

          {/* דגלים אדומים */}
          <div className="border-b border-line border-s px-5 py-4 lg:border-b-0">
            <div className="text-[11px] font-bold tracking-wide text-ink-soft">דגלים אדומים</div>
            <div key={kpi.redFlags} className="anim-pop font-display text-5xl leading-[1.05] text-bad tabular-nums">
              {kpi.redFlags}
            </div>
            <div className="mt-2 flex items-center gap-1">
              {Array.from({ length: Math.min(kpi.redFlags, 12) }).map((_, i) => (
                <span key={i} className="h-2 w-2 rounded-full bg-bad/70" style={{ opacity: 1 - i * 0.06 }} />
              ))}
              {kpi.redFlags === 0 && <span className="text-[11px] font-bold text-good">✓ הכול מסווג בביטחון גבוה</span>}
            </div>
            <div className="mt-1.5 text-[11px] text-ink-soft">ביטחון נמוך מ־60% · כולל חשבוניות שלא סווגו</div>
          </div>

          {/* מילון למידה */}
          <div className="border-s border-line px-5 py-4 max-lg:border-t-0 lg:border-b-0">
            <div className="text-[11px] font-bold tracking-wide text-ink-soft">מיפויים נלמדים</div>
            <div key={kpi.learnedCount} className="anim-pop font-display text-5xl leading-[1.05] text-gold-600 tabular-nums">
              {kpi.learnedCount}
            </div>
            <div className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-gold-300 bg-gold-100 px-2 py-0.5 text-[11px] font-bold text-gold-700">
              <span>🧠</span> נשמר ב־localStorage
            </div>
            <div className="mt-1.5 text-[11px] text-ink-soft">ספק → קטגוריה · מוחל אוטומטית בטעינה</div>
          </div>

          {/* סה״כ הוצאות */}
          <div className="border-s border-line px-5 py-4 max-lg:border-t-0 lg:border-b-0">
            <div className="text-[11px] font-bold tracking-wide text-ink-soft">סה״כ הוצאות (כולל מע״מ)</div>
            <div key={Math.round(kpi.ilsSum)} className="anim-pop font-display text-4xl leading-[1.15] text-ink tabular-nums sm:text-5xl">
              {formatILS(kpi.ilsSum)}
            </div>
            <div className="mt-2 text-[11px] font-bold text-ink-soft">
              {kpi.fxSum > 0 ? (
                <>
                  <span className="rounded bg-pine-100 px-1.5 py-0.5 text-pine-700" dir="ltr">
                    +{formatAmount(kpi.fxSum, "USD")}
                  </span>{" "}
                  במטבע זר (לא כולל בשקלים)
                </>
              ) : (
                `${kpi.total} חשבוניות נקלטו ביומן`
              )}
            </div>
          </div>
        </section>

        {/* ======= טבלת החשבוניות ======= */}
        <main className="py-5 pb-14">
          <InvoiceTable rows={rows} flashIds={flashIds} onClassify={handleClassify} />

          <footer className="mt-6 flex flex-wrap items-center justify-between gap-2 px-1 text-[11px] text-ink-soft">
            <span>
              מנוע סיווג מקומי · חוקים אוטומטיים + חיפוש אינטרנט מדומה + למידה ידנית · נתוני ההדגמה מבוססים על ספקים אמיתיים
            </span>
            <span className="font-bold text-pine-600">
              מקור: Auto-Rule · Web-Lookup · Learned-Manual · Manual-Override
            </span>
          </footer>
        </main>
      </div>

      {/* ======= שכבות ======= */}
      <LearnedDrawer
        open={drawerOpen}
        mappings={mappings}
        onClose={() => setDrawerOpen(false)}
        onDelete={handleDeleteMapping}
      />

      {bulkOpen && (
        <BulkReviewModal
          targets={bulkTargets}
          onClose={() => {
            setBulkOpen(false);
            setBulkRunning(false);
          }}
          onApply={handleBulkApply}
        />
      )}

      <ToastStack toasts={toasts} />
    </div>
  );
}
