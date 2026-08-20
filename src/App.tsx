import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import InvoiceTable from "./components/InvoiceTable";
import LearnedDrawer from "./components/LearnedDrawer";
import BulkReviewModal, { type BulkApplyPayload } from "./components/BulkReviewModal";
import WebSearchModal, { type WebApplyPayload } from "./components/WebSearchModal";
import UploadZone from "./components/UploadZone";
import StartScreen from "./components/StartScreen";
import ExportModal from "./components/ExportModal";
import DiagnosticPanel from "./components/DiagnosticPanel";
import { buildSeedRows } from "./lib/data";
import {
  classifyRow,
  classifyInvoice,
  loadMappings,
  saveMappings,
  clearMappings,
  isUserTouchedSource,
  mergeWithLearnedMappings,
  formatILS,
  formatAmount,
  type InvoiceRow,
  type LearnedMapping,
} from "./lib/classifier";
import { normalizeVatId } from "./lib/vatMatcher";
import { classifyWithAI } from "./lib/aiClassifier";
import { buildInvoicesFromRecords, ImportParseError, parseInvoiceFile } from "./lib/importer";
import { exportInvoicesToExcel, type ExportOptions } from "./lib/export";

/* ---------------- שמירת dataset ---------------- */

const META_KEY = "invoice_dataset_meta";

interface DatasetMeta {
  fileName: string;
  uploadedAt: string;
  source: "sample" | "file";
  storageKey: string;
  rowCount: number;
}

function storageKeyFor(fileName: string): string {
  return `invoice_data_${fileName.replace(/[^\w.\u0590-\u05FF-]/g, "_")}`;
}

function loadPersistedDataset(): { rows: InvoiceRow[]; meta: DatasetMeta } | null {
  try {
    const rawMeta = localStorage.getItem(META_KEY);
    if (!rawMeta) return null;
    const meta = JSON.parse(rawMeta) as DatasetMeta;
    if (!meta?.storageKey) return null;
    const rawRows = localStorage.getItem(meta.storageKey);
    if (!rawRows) return null;
    const rows = JSON.parse(rawRows) as InvoiceRow[];
    if (!Array.isArray(rows) || rows.length === 0) return null;
    return { rows, meta };
  } catch {
    return null;
  }
}

function persistDataset(rows: InvoiceRow[], meta: DatasetMeta) {
  try {
    localStorage.setItem(meta.storageKey, JSON.stringify(rows));
    localStorage.setItem(META_KEY, JSON.stringify(meta));
  } catch {
    /* אחסון מלא/לא זמין — ממשיכים בזיכרון בלבד */
  }
}

function clearPersistedDataset(meta: DatasetMeta | null) {
  try {
    if (meta?.storageKey) localStorage.removeItem(meta.storageKey);
    localStorage.removeItem(META_KEY);
  } catch {
    /* noop */
  }
}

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
          <span className="mt-0.5 shrink-0">{t.kind === "ok" ? "✓" : "⚠"}</span>
          <span className="leading-5">{t.text}</span>
        </div>
      ))}
    </div>
  );
}

/* ---------------- KPI ---------------- */

function Kpi({
  label,
  value,
  sub,
  accent,
  delay,
}: {
  label: string;
  value: string;
  sub?: string;
  accent?: string;
  delay: number;
}) {
  return (
    <div
      className="anim-rise relative overflow-hidden rounded-lg border border-line bg-card px-5 py-4 shadow-card"
      style={{ animationDelay: `${delay}ms` }}
    >
      <div className="absolute inset-y-0 right-0 w-1.5 bg-gradient-to-b from-pine-500 to-pine-700" />
      <div className="text-[11px] font-bold tracking-wide text-ink-soft">{label}</div>
      <div className={`font-display text-[2.6rem] leading-10 tabular-nums ${accent ?? "text-pine-800"}`} key={value}>
        <span className="anim-pop inline-block">{value}</span>
      </div>
      {sub && <div className="mt-0.5 text-[11px] font-bold text-ink-soft">{sub}</div>}
    </div>
  );
}

/* ---------------- App ---------------- */

export default function App() {
  const [rows, setRows] = useState<InvoiceRow[] | null>(() => {
    const persisted = loadPersistedDataset();
    if (!persisted) return null;
    // ריפוי עצמי לנתוני ההדגמה: בונים מחדש מה־seed ושומרים רק סיווגים שהמשתמש נגע בהם
    if (persisted.meta.source === "sample") {
      const mappings = loadMappings();
      const fresh = buildSeedRows();
      const prevById = new Map(persisted.rows.map((r) => [r.id, r]));
      return fresh.map((r) => {
        const prev = prevById.get(r.id);
        if (prev && isUserTouchedSource(prev.source)) {
          return { ...r, category: prev.category, subCategory: prev.subCategory, confidence: prev.confidence, source: prev.source };
        }
        return classifyInvoice(r, mappings);
      });
    }
    return persisted.rows.map((r) => ({ ...r, vatId: r.vatId ?? normalizeVatId(r.supplierVatId) }));
  });
  const [datasetMeta, setDatasetMeta] = useState<DatasetMeta | null>(() => {
    try {
      const raw = localStorage.getItem(META_KEY);
      return raw ? (JSON.parse(raw) as DatasetMeta) : null;
    } catch {
      return null;
    }
  });
  const [mappings, setMappings] = useState<Record<string, LearnedMapping>>(() => loadMappings());
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkRunning, setBulkRunning] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [clientFilter, setClientFilter] = useState<string>("all");
  const [searchRow, setSearchRow] = useState<InvoiceRow | null>(null);
  const [searchingId, setSearchingId] = useState<string | null>(null);
  const [parsing, setParsing] = useState(false);
  const [armClear, setArmClear] = useState(false);
  const [flashIds, setFlashIds] = useState<Set<string>>(new Set());
  const [toasts, setToasts] = useState<Toast[]>([]);

  const flashTimer = useRef<number | null>(null);
  const armTimer = useRef<number | null>(null);
  const searchTimer = useRef<number | null>(null);
  const toastSeq = useRef(0);

  const safeRows = useMemo(() => rows ?? [], [rows]);

  const vatOf = useCallback((r: InvoiceRow) => r.vatId ?? normalizeVatId(r.supplierVatId), []);

  const pushToast = useCallback((kind: "ok" | "warn", text: string) => {
    const id = ++toastSeq.current;
    setToasts((t) => [...t.slice(-3), { id, kind, text }]);
    window.setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4600);
  }, []);

  const flash = useCallback((ids: string[]) => {
    if (flashTimer.current) window.clearTimeout(flashTimer.current);
    setFlashIds(new Set(ids));
    flashTimer.current = window.setTimeout(() => setFlashIds(new Set()), 1400);
  }, []);

  /* ---------- החלפת dataset + שמירה ---------- */

  const replaceDataset = useCallback((newRows: InvoiceRow[], fileName: string, source: "sample" | "file") => {
    const meta: DatasetMeta = {
      fileName,
      source,
      uploadedAt: new Date().toISOString(),
      storageKey: storageKeyFor(fileName),
      rowCount: newRows.length,
    };
    setRows(newRows);
    setDatasetMeta(meta);
    persistDataset(newRows, meta);
  }, []);

  // שמירה אוטומטית בכל שינוי
  useEffect(() => {
    if (rows && datasetMeta) persistDataset(rows, datasetMeta);
  }, [rows, datasetMeta]);

  // איפוס מסנן הלקוח כשנטען dataset אחר
  useEffect(() => {
    setClientFilter("all");
  }, [datasetMeta?.storageKey]);

  /* ---------- סיווג ידני + למידה ---------- */

  const handleClassify = useCallback(
    (id: string, category: string, subCategory: string) => {
      setRows((prev) => {
        if (!prev) return prev;
        const target = prev.find((r) => r.id === id);
        if (!target) return prev;
        const supplier = target.supplierName;
        const next = prev.map((r) =>
          r.id === id
            ? {
                ...r,
                category,
                subCategory,
                confidence: category ? 100 : 0,
                source: category ? ("Manual-Override" as const) : null,
              }
            : r,
        );
        if (category) {
          const mapping: LearnedMapping = {
            category,
            subCategory,
            source: "Learned-Manual",
            updatedAt: new Date().toISOString(),
          };
          const nextMappings = { ...mappings, [supplier]: mapping };
          saveMappings(nextMappings);
          setMappings(nextMappings);
          // הפצה מיידית: כל שאר החשבוניות של אותו ספק
          return next.map((r) =>
            r.supplierName === supplier && r.id !== id ? { ...r, ...classifyRow(supplier, nextMappings, vatOf(r)) } : r,
          );
        }
        return next;
      });
      flash([id]);
    },
    [mappings, flash, vatOf],
  );

  const handleDeleteMapping = useCallback(
    (supplier: string) => {
      const next = { ...mappings };
      delete next[supplier];
      saveMappings(next);
      setMappings(next);
      const affectedIds = safeRows.filter((r) => r.supplierName === supplier).map((r) => r.id);
      setRows((prev) =>
        prev
          ? prev.map((r) =>
              r.supplierName === supplier && !isUserTouchedSource(r.source)
                ? { ...r, ...classifyRow(supplier, next, vatOf(r), r.fileName) }
                : r,
            )
          : prev,
      );
      flash(affectedIds);
      pushToast("warn", `המיפוי של "${supplier}" נמחק — ${affectedIds.length} חשבוניות הושבו לסיווג המקורי`);
    },
    [mappings, safeRows, flash, pushToast, vatOf],
  );

  /** עריכת מיפוי מהמגירה → עדכון localStorage + הפצה מיידית לכל חשבוניות הספק */
  const handleMappingUpdated = useCallback(
    (supplier: string, category: string, subCategory: string) => {
      const mapping: LearnedMapping = {
        category,
        subCategory,
        source: "Learned-Manual-Updated",
        updatedAt: new Date().toISOString(),
      };
      const next = { ...mappings, [supplier]: mapping };
      saveMappings(next);
      setMappings(next);

      const affected = safeRows.filter((r) => r.supplierName === supplier);
      const affectedIds = affected.map((r) => r.id);
      setRows((prev) =>
        prev
          ? prev.map((r) =>
              r.supplierName === supplier
                ? { ...r, category, subCategory, confidence: 100, source: "Learned-Manual-Updated" }
                : r,
            )
          : prev,
      );
      flash(affectedIds);
      pushToast("ok", `המיפוי עודכן והוחל על ${affected.length} שורות`);
    },
    [mappings, safeRows, flash, pushToast],
  );

  /* ---------- מעבר מנוע ה־AI ---------- */

  /** סיווג חשבוניות שנותרו ללא מענה — הסתמכות על אותות סמנטיים, סכום, דפוסי עבר והקשר */
  const runAiPass = useCallback(
    async (rowsNow: InvoiceRow[]) => {
      const targets = rowsNow.filter((r) => !r.category);
      if (targets.length === 0) return;
      const results = await Promise.all(
        targets.map(async (r) => ({
          row: r,
          res: await classifyWithAI({
            supplierName: r.supplierName,
            vatId: r.vatId || undefined,
            amount: r.totalWithVat,
            invoiceNumber: r.invoiceNumber,
            fileName: r.fileName,
            emailSubject: r.emailSubject,
            clientName: r.clientName,
            historicalInvoices: rowsNow
              .filter((o) => o.supplierName === r.supplierName && o.category && o.id !== r.id)
              .map((o) => ({ category: o.category, subCategory: o.subCategory })),
          }),
        })),
      );
      const upgrades = results.filter(
        (x) => x.res.confidence >= 55 && x.res.category && x.res.category !== "אחר",
      );
      if (upgrades.length === 0) return;
      const byId = new Map(upgrades.map((u) => [u.row.id, u.res]));
      setRows((prev) =>
        prev
          ? prev.map((r) => {
              const res = byId.get(r.id);
              return res
                ? {
                    ...r,
                    category: res.category,
                    subCategory: res.subCategory,
                    confidence: Math.min(res.confidence, 88),
                    source: "AI-Engine" as const,
                  }
                : r;
            })
          : prev,
      );
      flash(upgrades.map((u) => u.row.id));
      pushToast("ok", `🤖 מנוע ה־AI סיווג ${upgrades.length} חשבוניות נוספות`);
    },
    [flash, pushToast],
  );

  /* ---------- ייצוא לאקסל ---------- */

  const handleExport = useCallback(
    async (opts: ExportOptions) => {
      if (!rows || rows.length === 0) return;
      try {
        const res = await exportInvoicesToExcel(rows, opts);
        setExportOpen(false);
        pushToast("ok", `יוצאו ${res.rowCount} חשבוניות לקובץ ${res.fileName}`);
      } catch {
        pushToast("warn", "הייצוא נכשל — נסו שנית");
      }
    },
    [rows, pushToast],
  );

  /* ---------- סיווג מהיר (המוני) ---------- */

  const unclassifiedRows = useMemo(() => safeRows.filter((r) => !r.category), [safeRows]);

  const handleBulkApply = useCallback(
    (payload: BulkApplyPayload[]) => {
      const nextMappings = { ...mappings };
      const idToApply = new Map<string, BulkApplyPayload>();
      payload.forEach((p) => {
        nextMappings[p.supplier] = {
          category: p.category,
          subCategory: p.subCategory,
          source: p.source,
          updatedAt: new Date().toISOString(),
        };
        p.rowIds.forEach((id) => idToApply.set(id, p));
      });
      saveMappings(nextMappings);
      setMappings(nextMappings);

      const affectedIds: string[] = [];
      setRows((prev) =>
        prev
          ? prev.map((r) => {
              const p = idToApply.get(r.id);
              if (p) {
                affectedIds.push(r.id);
                return { ...r, category: p.category, subCategory: p.subCategory, confidence: p.confidence, source: p.source };
              }
              return r;
            })
          : prev,
      );
      setBulkOpen(false);
      flash(affectedIds);
      pushToast("ok", `סווגו ${affectedIds.length} חשבוניות ונשמרו ${payload.length} מיפויים במילון`);

      // מה שהחיפוש לא מצא — מנוע ה־AI מנסה לסווג לפי אותות פנימיים
      const projected = safeRows.map((r) => {
        const p = idToApply.get(r.id);
        return p ? { ...r, category: p.category, subCategory: p.subCategory, confidence: p.confidence, source: p.source } : r;
      });
      void runAiPass(projected);
    },
    [mappings, safeRows, flash, pushToast, runAiPass],
  );

  const runBulkSearch = useCallback(async () => {
    setBulkRunning(true);
    setBulkOpen(true);
    window.setTimeout(() => setBulkRunning(false), 400);
  }, []);

  /* ---------- חיפוש חי לשורה ---------- */

  const handleSearch = useCallback((row: InvoiceRow) => {
    if (searchTimer.current) window.clearTimeout(searchTimer.current);
    setSearchingId(row.id);
    searchTimer.current = window.setTimeout(() => {
      setSearchingId(null);
      setSearchRow(row);
    }, 300);
  }, []);

  const handleWebApply = useCallback(
    (payload: WebApplyPayload) => {
      const { supplier } = payload;
      if (payload.learn) {
        const mapping: LearnedMapping = {
          category: payload.category,
          subCategory: payload.subCategory,
          source: "Learned-Web",
          updatedAt: new Date().toISOString(),
        };
        const next = { ...mappings, [supplier]: mapping };
        saveMappings(next);
        setMappings(next);
        const affectedIds = safeRows.filter((r) => r.supplierName === supplier).map((r) => r.id);
        setRows((prev) =>
          prev
            ? prev.map((r) =>
                r.supplierName === supplier
                  ? { ...r, category: payload.category, subCategory: payload.subCategory, confidence: 100, source: "Learned-Web" }
                  : r,
              )
            : prev,
        );
        flash(affectedIds);
        pushToast("ok", `הסיווג נשמר והוחל על כל השורות · ${affectedIds.length} חשבוניות עודכנו ל־100%`);
      } else {
        setRows((prev) =>
          prev
            ? prev.map((r) =>
                r.id === payload.rowId
                  ? { ...r, category: payload.category, subCategory: payload.subCategory, confidence: 85, source: "Web-Lookup" }
                  : r,
              )
            : prev,
        );
        flash([payload.rowId]);
        pushToast("ok", "הסיווג עודכן בהצלחה");
      }
      setSearchRow(null);
    },
    [mappings, safeRows, flash, pushToast],
  );

  /* ---------- העלאה / הדגמה / ניקוי ---------- */

  const handleFile = useCallback(
    async (file: File) => {
      if (parsing) return;
      const ext = file.name.toLowerCase();
      if (!/\.(csv|xlsx|xls)$/.test(ext)) {
        pushToast("warn", "סוג קובץ לא נתמך — יש להעלות CSV, XLSX או XLS בלבד");
        return;
      }
      setParsing(true);
      try {
        const records = await parseInvoiceFile(file);
        const { rows: built, stats } = buildInvoicesFromRecords(records, mappings);
        console.log("[invoice-import] first invoice:", built[0]);
        if (built.length === 0) {
          throw new ImportParseError("לא נמצאו שורות חשבוניות תקינות בקובץ");
        }
        replaceDataset(built, file.name, "file");
        flash(built.map((r) => r.id));
        const learnedPart = stats.learned > 0 ? `, ${stats.learned} ממילון הלמידה` : "";
        const vatPart = stats.vat > 0 ? `, ${stats.vat} זוהו לפי ע.מ.` : "";
        const webPart = stats.web > 0 ? `, ${stats.web} ממאגר הספקים` : "";
        const filePart = stats.fileNameHits > 0 ? `, ${stats.fileNameHits} משמות הקבצים` : "";
        const skippedPart = stats.skipped > 0 ? ` · ${stats.skipped} שורות דולגו (ללא ספק)` : "";
        pushToast(
          "ok",
          `נטענו ${stats.total} חשבוניות מ־${file.name} · ${stats.fromFile} סווגו מהקובץ, ${stats.auto} אוטומטית${learnedPart}${vatPart}${webPart}${filePart} · ${stats.unclassified} דורשות בדיקה${skippedPart}`,
        );
        // מנוע ה־AI מנסה לסווג את מה שנותר ללא מענה
        void runAiPass(built);
      } catch (e) {
        pushToast("warn", e instanceof Error ? e.message : "שגיאה בטעינת הקובץ");
      } finally {
        setParsing(false);
      }
    },
    [parsing, mappings, replaceDataset, flash, pushToast, runAiPass],
  );

  const loadSample = useCallback(() => {
    // שרשרת הסיווג המלאה על נתוני ההדגמה + מילון הלמידה הקיים
    const merged = buildSeedRows().map((r) => classifyInvoice(r, mappings));
    replaceDataset(merged, "LIST.csv", "sample");
    flash(merged.map((r) => r.id));
    pushToast(
      "ok",
      `נטען LIST.csv · ${merged.length} חשבוניות מהדגמה${
        Object.keys(mappings).length > 0 ? " — מילון הלמידה הוחל על הספקים המוכרים" : ""
      }`,
    );
    // מנוע ה־AI מנסה לסווג את מה שנותר ללא מענה
    void runAiPass(merged);
  }, [mappings, replaceDataset, flash, pushToast, runAiPass]);

  const handleClearClick = useCallback(() => {
    if (!armClear) {
      setArmClear(true);
      if (armTimer.current) window.clearTimeout(armTimer.current);
      armTimer.current = window.setTimeout(() => setArmClear(false), 3200);
      return;
    }
    if (armTimer.current) window.clearTimeout(armTimer.current);
    setArmClear(false);
    clearPersistedDataset(datasetMeta);
    setRows(null);
    setDatasetMeta(null);
    pushToast("warn", "הנתונים נוקו — ניתן לטעון קובץ חדש");
  }, [armClear, datasetMeta, pushToast]);

  const handleReset = useCallback(() => {
    clearMappings();
    setMappings({});
    setRows((prev) =>
      prev
        ? prev.map((r) =>
            isUserTouchedSource(r.source) ? r : { ...r, ...classifyRow(r.supplierName, {}, vatOf(r), r.fileName) },
          )
        : prev,
    );
    pushToast("warn", "מילון הלמידה אופס — כל השורות סווגו מחדש מהחוקים האוטומטיים");
  }, [pushToast, vatOf]);

  /* ---------- נגזרות תצוגה ---------- */

  const kpi = useMemo(() => {
    const total = safeRows.length;
    const classified = safeRows.filter((r) => r.category).length;
    return {
      total,
      autoPct: total ? Math.round((classified / total) * 100) : 0,
      redFlags: safeRows.filter((r) => r.confidence > 0 && r.confidence < 60).length + safeRows.filter((r) => !r.category).length,
      learnedCount: Object.keys(mappings).length,
      totalSum: safeRows.reduce((a, r) => (r.currency === "ILS" ? a + r.totalWithVat : a), 0),
      fxSum: safeRows.filter((r) => r.currency !== "ILS").reduce((a, r) => a + r.totalWithVat, 0),
    };
  }, [safeRows, mappings]);

  /** רשימת לקוחות ייחודית לסינון */
  const clients = useMemo(
    () => Array.from(new Set(safeRows.map((r) => r.clientName).filter((c) => c && c !== "—"))).sort((a, b) => a.localeCompare(b, "he")),
    [safeRows],
  );

  /** דפוסי עבר של הספק הנבדק בחיפוש החי — ניזונים למנוע ה־AI */
  const searchHistory = useMemo(
    () =>
      searchRow
        ? safeRows
            .filter((r) => r.supplierName === searchRow.supplierName && r.category && r.id !== searchRow.id)
            .map((r) => ({ category: r.category, subCategory: r.subCategory }))
        : [],
    [searchRow, safeRows],
  );

  const supplierCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    safeRows.forEach((r) => {
      counts[r.supplierName] = (counts[r.supplierName] ?? 0) + 1;
    });
    return counts;
  }, [safeRows]);

  const hasData = rows !== null && rows.length > 0;

  return (
    <div className="min-h-screen pb-16" dir="rtl">
      {/* ---------- Header ---------- */}
      <header className="sticky top-0 z-40 border-b-4 border-gold-400 bg-pine-950 text-white shadow-pop">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-md border-2 border-gold-400 bg-pine-900 font-display text-3xl text-gold-300">
              ₪
            </span>
            <div>
              <h1 className="font-display text-4xl leading-9">מסווג חשבוניות</h1>
              <p className="text-[11px] font-bold text-pine-300">יומן ספקים · מרשם ע.מ. · מילון למידה · ייצוא לאקסל</p>
            </div>
          </div>

          {datasetMeta && (
            <div
              className="hidden items-center gap-2 rounded-md border border-pine-700 bg-pine-900/80 px-3 py-1.5 text-xs md:flex"
              title={`נטען ב־${new Date(datasetMeta.uploadedAt).toLocaleString("he-IL")}`}
            >
              <span className="text-gold-300">📄</span>
              <span className="font-bold" dir="ltr">{datasetMeta.fileName}</span>
              <span className="text-pine-300">· {safeRows.length} שורות</span>
            </div>
          )}

          <div className="ms-auto flex flex-wrap items-center gap-2">
            <button
              onClick={() => setDrawerOpen(true)}
              className="inline-flex items-center gap-2 rounded-md border border-gold-500/60 bg-pine-900 px-4 py-2.5 text-sm font-extrabold text-gold-300 transition-all duration-200 hover:-translate-y-0.5 hover:bg-pine-800 hover:shadow-lg active:translate-y-0"
            >
              <span>🧠</span>
              מילון למידה
              <span className="anim-pop rounded-full bg-gold-400 px-2 py-0.5 font-display text-base leading-5 text-pine-950">
                {kpi.learnedCount}
              </span>
            </button>
            <button
              onClick={runBulkSearch}
              disabled={unclassifiedRows.length === 0 || bulkRunning}
              title={unclassifiedRows.length === 0 ? "אין שורות הדורשות סיווג" : "סריקת אינטרנט לכל השורות שלא סווגו"}
              className="inline-flex items-center gap-2 rounded-md bg-gold-400 px-4 py-2.5 text-sm font-extrabold text-pine-950 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:bg-gold-300 hover:shadow-lg active:translate-y-0 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:translate-y-0 disabled:hover:shadow-sm"
            >
              {bulkRunning ? (
                <svg className="anim-spin w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
                  <path d="M12 3a9 9 0 1 0 9 9" />
                </svg>
              ) : (
                <span>🔍</span>
              )}
              סיווג מהיר
              <span className="rounded-full bg-pine-950/15 px-2 py-0.5 font-display text-base leading-5">{unclassifiedRows.length}</span>
            </button>
            <button
              onClick={() => setExportOpen(true)}
              disabled={!rows || rows.length === 0}
              title={!rows || rows.length === 0 ? "אין נתונים לייצוא — טענו קובץ תחילה" : "ייצוא החשבוניות המסווגות לקובץ Excel"}
              className="inline-flex items-center gap-2 rounded-md bg-[#2b6b84] px-4 py-2.5 text-sm font-extrabold text-white shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#35809d] hover:shadow-lg active:translate-y-0 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:translate-y-0 disabled:hover:shadow-sm"
            >
              <span>📥</span>
              ייצוא לאקסל
            </button>
            <button
              onClick={handleReset}
              title="איפוס מילון הלמידה וסיווג מחדש"
              className="rounded-md border border-pine-700 bg-pine-900 px-3 py-2.5 text-sm text-pine-200 transition hover:border-pine-500 hover:text-white"
            >
              ♻️ איפוס מילון
            </button>
            <button
              onClick={handleClearClick}
              disabled={!hasData}
              title={!hasData ? "אין נתונים לניקוי" : "מחיקת הנתונים הטעונים והתחלה מחדש"}
              className={`rounded-md border px-3 py-2.5 text-sm font-bold transition disabled:cursor-not-allowed disabled:opacity-40 ${
                armClear
                  ? "anim-badge border-bad bg-bad text-white"
                  : "border-pine-700 bg-pine-900 text-pine-200 hover:border-bad/60 hover:text-[#f3b8b2]"
              }`}
            >
              {armClear ? "לחצו שוב לאישור" : "🗑️ נקה נתונים"}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1440px] space-y-5 px-4 pt-5 sm:px-6">
        {!hasData ? (
          <StartScreen onLoadSample={loadSample} onFile={handleFile} parsing={parsing} />
        ) : (
          <>
            {/* ---------- אזור העלאה ---------- */}
            <UploadZone onFile={handleFile} parsing={parsing} />

            {/* ---------- KPI ---------- */}
            <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <Kpi
                label="סווג אוטומטית"
                value={`${kpi.autoPct}%`}
                sub={`${safeRows.filter((r) => r.category).length} מתוך ${kpi.total} חשבוניות`}
                delay={0}
              />
              <Kpi
                label="דגלים אדומים"
                value={String(kpi.redFlags)}
                sub="ביטחון נמוך או ללא סיווג"
                accent={kpi.redFlags > 0 ? "text-bad" : "text-pine-800"}
                delay={60}
              />
              <Kpi
                label="מיפויים נלמדים"
                value={String(kpi.learnedCount)}
                sub="שמורים ב־localStorage"
                delay={120}
              />
              <Kpi
                label="סה״כ הוצאות (₪)"
                value={formatILS(kpi.totalSum)}
                sub={kpi.fxSum > 0 ? `+ ${formatAmount(kpi.fxSum, "USD")} במט״ח` : "ללא מט״ח"}
                delay={180}
              />
            </section>

            {/* ---------- טבלה ---------- */}
            <InvoiceTable
              rows={rows ?? []}
              flashIds={flashIds}
              searchingId={searchingId}
              onClassify={handleClassify}
              onSearch={handleSearch}
              clients={clients}
              clientFilter={clientFilter}
              onClientFilterChange={setClientFilter}
            />

            <DiagnosticPanel rows={rows ?? []} mappings={mappings} />

            <footer className="anim-rise flex flex-wrap items-center justify-between gap-2 pb-4 text-[11px] text-ink-soft" style={{ animationDelay: "0.25s" }}>
              <span>
                מקור: VAT-Registry · Auto-Rule · File-Name · AI-Engine · Web-Lookup · Learned-Manual · Learned-Manual-Updated · Learned-Web · Manual-Override · File-Import
              </span>
              <span className="font-bold text-pine-600">הנתונים נשמרים מקומית בדפדפן · ע.מ. משמש כמפתח ראשי</span>
            </footer>
          </>
        )}
      </main>

      {/* ---------- שכבות ---------- */}
      <LearnedDrawer
        open={drawerOpen}
        mappings={mappings}
        supplierCounts={supplierCounts}
        onClose={() => setDrawerOpen(false)}
        onDelete={handleDeleteMapping}
        onMappingUpdated={handleMappingUpdated}
      />

      {bulkOpen && (
        <BulkReviewModal
          targets={unclassifiedRows}
          onClose={() => setBulkOpen(false)}
          onApply={handleBulkApply}
        />
      )}

      {searchRow && (
        <WebSearchModal
          row={searchRow}
          history={searchHistory}
          onClose={() => setSearchRow(null)}
          onApply={handleWebApply}
        />
      )}

      <ExportModal
        open={exportOpen}
        totalRows={safeRows.length}
        classifiedCount={safeRows.filter((r) => Boolean(r.category)).length}
        onClose={() => setExportOpen(false)}
        onExport={handleExport}
      />

      <ToastStack toasts={toasts} />
    </div>
  );
}
