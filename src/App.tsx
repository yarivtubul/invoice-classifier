import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence } from "framer-motion";
import InvoiceTable from "./components/InvoiceTable";
import LearnedDrawer from "./components/LearnedDrawer";
import BulkReviewModal, { type BulkApplyPayload } from "./components/BulkReviewModal";
import WebSearchModal, { type WebApplyPayload } from "./components/WebSearchModal";
import ExportModal from "./components/ExportModal";
import UploadZone from "./components/UploadZone";
import StartScreen from "./components/StartScreen";
import { exportInvoicesToExcel, type ExportOptions } from "./lib/export";
import { buildSeedRows } from "./lib/data";
import {
  classifyRow,
  classifyInvoice,
  loadMappings,
  saveMappings,
  clearMappings,
  isUserTouchedSource,
  formatILS,
  formatAmount,
  type InvoiceRow,
  type LearnedMapping,
} from "./lib/classifier";
import { normalizeVatId } from "./lib/vatMatcher";
import {
  buildInvoicesFromRecords,
  parseInvoiceFile,
  ImportParseError,
} from "./lib/importer";

/* ---------------- שמירת dataset ---------------- */

const META_KEY = "invoice_dataset_meta";

interface DatasetMeta {
  fileName: string;
  uploadedAt: string;
  source: "sample" | "file";
  storageKey: string;
  rowCount: number;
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

    // ריפוי עצמי לנתוני ההדגמה: בונים מחדש מה־seed (תאריכים תקינים + ע.מ. מנורמל),
    // שומרים סיווגים שהמשתמש נגע בהם, ומסווגים מחדש את השאר במנוע העדכני (כולל מרשם ע.מ.)
    if (meta.source === "sample") {
      const fresh = buildSeedRows();
      const prevById = new Map(rows.map((r) => [r.id, r]));
      const learned = loadMappings();
      const merged = fresh.map((r) => {
        const prev = prevById.get(r.id);
        if (prev && isUserTouchedSource(prev.source)) {
          return {
            ...r,
            category: prev.category,
            subCategory: prev.subCategory,
            confidence: prev.confidence,
            source: prev.source,
          };
        }
        return { ...r, ...classifyRow(r.supplierName, learned, r.vatId) };
      });
      return { rows: merged, meta };
    }

    return { rows, meta };
  } catch {
    return null;
  }
}

function storageKeyFor(fileName: string): string {
  return `invoice_data_${fileName.replace(/[^\w.\u0590-\u05FF-]/g, "_")}`;
}

/** תאימות לאחור: שורות שנשמרו לפני הוספת שדה vatId המנורמל */
const vatOf = (r: InvoiceRow): string => r.vatId || normalizeVatId(r.supplierVatId);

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
  const [persisted] = useState(loadPersistedDataset);
  const [rows, setRows] = useState<InvoiceRow[] | null>(persisted?.rows ?? null);
  const [datasetMeta, setDatasetMeta] = useState<DatasetMeta | null>(persisted?.meta ?? null);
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
  const toastId = useRef(0);

  const pushToast = useCallback((kind: Toast["kind"], text: string) => {
    const id = ++toastId.current;
    setToasts((prev) => [...prev.slice(-2), { id, kind, text }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 5200);
  }, []);

  const flash = useCallback((ids: string[]) => {
    setFlashIds(new Set(ids));
    if (flashTimer.current) window.clearTimeout(flashTimer.current);
    flashTimer.current = window.setTimeout(() => setFlashIds(new Set()), 1500);
  }, []);

  /* ---------- שמירה אוטומטית של ה־dataset ---------- */

  useEffect(() => {
    if (!rows || !datasetMeta) return;
    try {
      localStorage.setItem(datasetMeta.storageKey, JSON.stringify(rows));
      localStorage.setItem(META_KEY, JSON.stringify({ ...datasetMeta, rowCount: rows.length }));
    } catch {
      /* אחסון מלא או חסום — ממשיכים בזיכרון */
    }
  }, [rows, datasetMeta]);

  const replaceDataset = useCallback(
    (newRows: InvoiceRow[], fileName: string, source: DatasetMeta["source"]) => {
      const storageKey = storageKeyFor(fileName);
      setDatasetMeta((prev) => {
        if (prev && prev.storageKey !== storageKey) {
          try {
            localStorage.removeItem(prev.storageKey);
          } catch {
            /* noop */
          }
        }
        return {
          fileName,
          uploadedAt: new Date().toISOString(),
          source,
          storageKey,
          rowCount: newRows.length,
        };
      });
      setRows(newRows);
    },
    [],
  );

  /* ---------- טעינת קובץ ---------- */

  const handleFileUpload = useCallback(
    async (file: File) => {
      if (parsing) return;
      if (!/\.(csv|xlsx|xls)$/i.test(file.name)) {
        pushToast("warn", "סוג קובץ לא נתמך — יש להעלות CSV, XLSX או XLS בלבד");
        return;
      }
      setParsing(true);
      try {
        const records = await parseInvoiceFile(file);
        const { rows: built, stats } = buildInvoicesFromRecords(records, mappings);
        // לוג זמני לאימות — בודק שעמודת "תאריך חשבונית" נקלטה כראוי (invoiceDate)
        console.log("[invoice-import] first invoice:", built[0]);
        if (built.length === 0) {
          throw new ImportParseError("לא נמצאו שורות חשבוניות תקינות בקובץ");
        }
        replaceDataset(built, file.name, "file");
        flash(built.map((r) => r.id));
        const learnedPart = stats.learned > 0 ? `, ${stats.learned} ממילון הלמידה` : "";
        const vatPart = stats.vat > 0 ? `, ${stats.vat} זוהו לפי ע.מ.` : "";
        const fileHintPart = stats.fileHint > 0 ? `, ${stats.fileHint} לפי שם הקובץ` : "";
        const skippedPart = stats.skipped > 0 ? ` · ${stats.skipped} שורות דולגו (ללא ספק)` : "";
        pushToast(
          "ok",
          `נטענו ${stats.total} חשבוניות מ־${file.name} · ${stats.fromFile} סווגו מהקובץ, ${stats.auto} אוטומטית${learnedPart}${vatPart}${fileHintPart} · ${stats.unclassified} דורשות בדיקה${skippedPart}`,
        );
      } catch (e) {
        pushToast("warn", e instanceof Error ? e.message : "שגיאה בטעינת הקובץ");
      } finally {
        setParsing(false);
      }
    },
    [parsing, mappings, replaceDataset, flash, pushToast],
  );

  const loadSample = useCallback(() => {
    // נתוני ההדגמה דרך המנוע המלא: מילון למידה (גם לפי שם קנוני מע.מ.) → מרשם ע.מ. → חוקים
    const merged = buildSeedRows().map((r) => classifyInvoice(r, mappings));
    replaceDataset(merged, "LIST.csv", "sample");
    flash(merged.map((r) => r.id));
    pushToast(
      "ok",
      `נטען LIST.csv · ${merged.length} חשבוניות מהדגמה${
        Object.keys(mappings).length > 0 ? " — מילון הלמידה הוחל על הספקים המוכרים" : ""
      }`,
    );
  }, [mappings, replaceDataset, flash, pushToast]);

  const handleClearClick = useCallback(() => {
    if (!armClear) {
      setArmClear(true);
      if (armTimer.current) window.clearTimeout(armTimer.current);
      armTimer.current = window.setTimeout(() => setArmClear(false), 3200);
      return;
    }
    if (armTimer.current) window.clearTimeout(armTimer.current);
    setArmClear(false);
    if (datasetMeta) {
      try {
        localStorage.removeItem(datasetMeta.storageKey);
        localStorage.removeItem(META_KEY);
      } catch {
        /* noop */
      }
    }
    setRows(null);
    setDatasetMeta(null);
    pushToast("warn", "הנתונים נוקו — מילון הלמידה נשמר ויוחל על הקובץ הבא");
  }, [armClear, datasetMeta, pushToast]);

  /* ---------- מדדי KPI ---------- */

  const safeRows = useMemo(() => rows ?? [], [rows]);

  const kpi = useMemo(() => {
    const total = safeRows.length;
    const classified = safeRows.filter((r) => r.source !== null).length;
    return {
      total,
      autoPct: total ? Math.round((classified / total) * 100) : 0,
      redFlags: safeRows.filter((r) => r.confidence < 60).length,
      learnedCount: Object.keys(mappings).length,
      unclassified: safeRows.filter((r) => !r.category).length,
      ilsSum: safeRows.filter((r) => r.currency === "ILS").reduce((a, r) => a + r.totalWithVat, 0),
      fxSum: safeRows.filter((r) => r.currency !== "ILS").reduce((a, r) => a + r.totalWithVat, 0),
    };
  }, [safeRows, mappings]);

  /** רשימת לקוחות ייחודית לסינון */
  const clients = useMemo(
    () => Array.from(new Set(safeRows.map((r) => r.clientName).filter(Boolean))).sort((a, b) => a.localeCompare(b, "he")),
    [safeRows],
  );

  // איפוס מסנן הלקוח כשנטען dataset אחר
  useEffect(() => {
    setClientFilter("all");
  }, [datasetMeta?.storageKey]);

  /** מספר השורות בטבלה לכל ספק — לאישור שינויי מילון רחבים במגירה */
  const supplierCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    safeRows.forEach((r) => {
      counts[r.supplierName] = (counts[r.supplierName] ?? 0) + 1;
    });
    return counts;
  }, [safeRows]);

  /* ---------- לולאת הלמידה ---------- */

  /** שינוי ידני בטבלה → שמירה במילון + הפצה לכל חשבוניות הספק */
  const handleClassify = useCallback(
    (rowId: string, category: string, subCategory: string) => {
      const row = safeRows.find((r) => r.id === rowId);
      if (!row) return;
      const supplier = row.supplierName;

      // בחירה ריקה = ביטול למידה והחזרה לסיווג המקורי
      if (!category) {
        if (mappings[supplier]) {
          const next = { ...mappings };
          delete next[supplier];
          saveMappings(next);
          setMappings(next);
          const affectedIds = safeRows.filter((r) => r.supplierName === supplier).map((r) => r.id);
          setRows((prev) =>
            prev
              ? prev.map((r) =>
                  r.supplierName === supplier
                    ? { ...r, ...classifyRow(supplier, next, vatOf(r), r.fileName) }
                    : r,
                )
              : prev,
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

      const affectedIds = safeRows.filter((r) => r.supplierName === supplier).map((r) => r.id);
      setRows((prev) =>
        prev
          ? prev.map((r) =>
              r.supplierName === supplier
                ? { ...r, category, subCategory, confidence: 100, source: "Learned-Manual" }
                : r,
            )
          : prev,
      );
      flash(affectedIds);
      pushToast("ok", `"${supplier}" נשמר במילון הלמידה · עודכנו ${affectedIds.length} חשבוניות ל־100%`);
    },
    [safeRows, mappings, flash, pushToast],
  );

  /** מחיקת מיפוי מהמגירה → השבת השורות המושפעות לסיווג המקורי */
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
              r.supplierName === supplier ? { ...r, ...classifyRow(supplier, next, vatOf(r), r.fileName) } : r,
            )
          : prev,
      );
      flash(affectedIds);
      pushToast("warn", `המיפוי של "${supplier}" נמחק — ${affectedIds.length} חשבוניות הושבו לסיווג המקורי`);
    },
    [mappings, safeRows, flash, pushToast],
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

  /* ---------- סיווג המוני ---------- */

  const bulkTargets = useMemo(() => safeRows.filter((r) => !r.category), [safeRows]);

  const handleBulkApply = useCallback(
    (payload: BulkApplyPayload[]) => {
      setRows((prev) =>
        prev
          ? prev.map((r) => {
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
            })
          : prev,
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

  /* ---------- חיפוש חי לשורה בודדת ---------- */

  /** לחיצה על כפתור החיפוש בשורה → ספינר קצר ואז פתיחת המודאל */
  const handleSearch = useCallback((row: InvoiceRow) => {
    if (searchTimer.current) window.clearTimeout(searchTimer.current);
    setSearchingId(row.id);
    searchTimer.current = window.setTimeout(() => {
      setSearchingId(null);
      setSearchRow(row);
    }, 300);
  }, []);

  /** החלת תוצאת חיפוש: חד־פעמית (85%) או למידה והפצה לכל שורות הספק (100%) */
  const handleWebApply = useCallback(
    (payload: WebApplyPayload) => {
      if (!rows) return;
      const row = rows.find((r) => r.id === payload.rowId);
      if (!row) return;
      const supplier = row.supplierName;

      if (payload.mode === "apply") {
        // החלה על שורה זו בלבד — ללא שמירה במילון הלמידה
        setRows((prev) =>
          prev
            ? prev.map((r) =>
                r.id === payload.rowId
                  ? {
                      ...r,
                      category: payload.category,
                      subCategory: payload.subCategory,
                      confidence: 85,
                      source: "Web-Lookup",
                    }
                  : r,
              )
            : prev,
        );
        flash([payload.rowId]);
        pushToast("ok", `הסיווג עודכן בהצלחה · "${supplier}" → ${payload.category} (85%)`);
      } else {
        // למד והחל — שמירה במילון + הפצה מיידית לכל חשבוניות הספק
        const mapping: LearnedMapping = {
          category: payload.category,
          subCategory: payload.subCategory,
          source: "Learned-Web",
          updatedAt: new Date().toISOString(),
        };
        const next = { ...mappings, [supplier]: mapping };
        saveMappings(next);
        setMappings(next);
        const affectedIds = rows.filter((r) => r.supplierName === supplier).map((r) => r.id);
        setRows((prev) =>
          prev
            ? prev.map((r) =>
                r.supplierName === supplier
                  ? {
                      ...r,
                      category: payload.category,
                      subCategory: payload.subCategory,
                      confidence: 100,
                      source: "Learned-Web",
                    }
                  : r,
              )
            : prev,
        );
        flash(affectedIds);
        pushToast(
          "ok",
          `הסיווג נשמר והוחל על כל השורות · ${affectedIds.length} חשבוניות של "${supplier}" עודכנו ל־100%`,
        );
      }
      setSearchRow(null);
    },
    [rows, mappings, flash, pushToast],
  );

  /** איפוס מילון הלמידה — סיווג מחדש מהחוקים, סיווגי File-Import נשמרים */
  const handleReset = useCallback(() => {
    clearMappings();
    setMappings({});
    setRows((prev) =>
      prev
        ? prev.map((r) =>
            isUserTouchedSource(r.source)
              ? r
              : { ...r, ...classifyRow(r.supplierName, {}, vatOf(r), r.fileName) },
          )
        : prev,
    );
    pushToast("warn", "מילון הלמידה אופס — הסיווגים נגזרו מחדש (סיווגים מהקובץ המקורי נשמרו)");
  }, [pushToast]);

  /* ---------- רינדור ---------- */

  const uploadTime = datasetMeta
    ? new Date(datasetMeta.uploadedAt).toLocaleTimeString("he-IL", {
        hour: "2-digit",
        minute: "2-digit",
      })
    : "";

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

            {/* שורת הקובץ הנוכחי */}
            {datasetMeta && rows && (
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1 rounded-full border border-pine-700 bg-pine-900/70 px-3.5 py-1.5 text-xs text-pine-100">
                  <span className="text-sm">📄</span>
                  <b className="text-white" dir="ltr">{datasetMeta.fileName}</b>
                  <span className="text-pine-500">·</span>
                  <span className="font-display text-base leading-4 text-gold-300 tabular-nums">{rows.length}</span>
                  שורות
                  <span className="text-pine-500">·</span>
                  נטען ב־{uploadTime}
                  {datasetMeta.source === "sample" && (
                    <span className="rounded-full bg-pine-700 px-2 py-0.5 font-bold text-pine-100">הדגמה</span>
                  )}
                </span>
                <button
                  onClick={handleClearClick}
                  className={`rounded-full border px-3.5 py-1.5 text-xs font-bold transition-all duration-200 ${
                    armClear
                      ? "anim-badge border-bad bg-bad text-white"
                      : "border-pine-700 bg-pine-900/70 text-pine-200 hover:border-bad/60 hover:text-[#f3b6b0]"
                  }`}
                >
                  🗑️ {armClear ? "לחיצה נוספת לאישור הניקוי" : "נקה נתונים"}
                </button>
              </div>
            )}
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
              סיווג מהיר
              <span className="rounded-full bg-pine-950/25 px-2 font-display text-lg leading-6">
                {kpi.unclassified}
              </span>
            </button>
            <button
              onClick={() => setExportOpen(true)}
              disabled={!rows || rows.length === 0}
              title={
                !rows || rows.length === 0
                  ? "אין נתונים לייצוא — טענו קובץ תחילה"
                  : "ייצוא החשבוניות המסווגות לקובץ Excel"
              }
              className="inline-flex items-center gap-2 rounded-md bg-[#2b6b84] px-4 py-2.5 text-sm font-extrabold text-white shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#35809d] hover:shadow-lg active:translate-y-0 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:translate-y-0 disabled:hover:shadow-sm"
            >
              <span>📥</span>
              ייצוא לאקסל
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

      {/* ======= אזור העלאה (כאשר יש נתונים) ======= */}
      {rows && (
        <div className="mx-auto max-w-[1440px] px-4 sm:px-6">
          <UploadZone onFile={handleFileUpload} parsing={parsing} />
        </div>
      )}

      {/* ======= תוכן ראשי ======= */}
      {!rows || !datasetMeta ? (
        <StartScreen onLoadSample={loadSample} onFile={handleFileUpload} parsing={parsing} />
      ) : (
        <div className="mx-auto max-w-[1440px] px-4 sm:px-6">
          {/* פס מדדים */}
          <section
            className="anim-rise relative z-10 mt-4 grid grid-cols-2 overflow-hidden rounded-lg border border-line bg-card shadow-card lg:grid-cols-4"
            style={{ animationDelay: "0.1s" }}
          >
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
                {safeRows.filter((r) => r.source).length} מתוך {kpi.total} חשבוניות
              </div>
            </div>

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

          {/* טבלת החשבוניות */}
          <main className="py-5 pb-14">
            <InvoiceTable
              rows={rows}
              flashIds={flashIds}
              searchingId={searchingId}
              onClassify={handleClassify}
              onSearch={handleSearch}
              clients={clients}
              clientFilter={clientFilter}
              onClientFilterChange={setClientFilter}
            />

            <footer className="mt-6 flex flex-wrap items-center justify-between gap-2 px-1 text-[11px] text-ink-soft">
              <span>
                מנוע סיווג מקומי · חוקים אוטומטיים + חיפוש אינטרנט מדומה + למידה ידנית + כיבוד סיווגי קובץ מקורי
              </span>
              <span className="font-bold text-pine-600">
                מקור: VAT-Registry · Auto-Rule · Web-Lookup · Learned-Manual · Learned-Manual-Updated · Learned-Web · Manual-Override · File-Import · File-Name
              </span>
            </footer>
          </main>
        </div>
      )}

      {/* ======= שכבות ======= */}
      <AnimatePresence>
        {searchRow && (
          <WebSearchModal
            key={searchRow.id}
            row={searchRow}
            onClose={() => setSearchRow(null)}
            onApply={handleWebApply}
          />
        )}
      </AnimatePresence>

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
          targets={bulkTargets}
          onClose={() => {
            setBulkOpen(false);
            setBulkRunning(false);
          }}
          onApply={handleBulkApply}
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
