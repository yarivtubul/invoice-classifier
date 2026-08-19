// ============================================================
// שכבת ייבוא קבצים — CSV (PapaParse) ו־XLSX/XLS (SheetJS)
// ============================================================

import Papa from "papaparse";
import {
  classifyRow,
  type Classification,
  type InvoiceRow,
  type LearnedMapping,
} from "./classifier";
import { normalizeVatId } from "./vatMatcher";

export class ImportParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ImportParseError";
  }
}

export interface ImportStats {
  total: number;
  fromFile: number;
  learned: number;
  auto: number;
  vat: number;
  fileHint: number;
  unclassified: number;
  skipped: number;
}

export interface RawInvoiceRecord {
  fileNumber: string;
  receivedDate: string;
  fileName: string;
  emailSubject: string;
  clientName: string;
  note: string;
  note2: string;
  status: string;
  invoiceNumber: string;
  invoiceDate: string;
  totalWithVat: string;
  currency: string;
  supplierName: string;
  supplierVatId: string;
  allocationNumber: string;
  journalEntry: string;
  existingCategory: string;
  existingSub: string;
}

const emptyRecord = (): RawInvoiceRecord => ({
  fileNumber: "",
  receivedDate: "",
  fileName: "",
  emailSubject: "",
  clientName: "",
  note: "",
  note2: "",
  status: "",
  invoiceNumber: "",
  invoiceDate: "",
  totalWithVat: "",
  currency: "",
  supplierName: "",
  supplierVatId: "",
  allocationNumber: "",
  journalEntry: "",
  existingCategory: "",
  existingSub: "",
});

/* ---------------- זיהוי כותרות עמודות ---------------- */

// נרמול: רווחים, נקודות, סוגריים, גרשיים וכו' — כדי ש"ע.מ. (ספק)" ו"סכום כולל מע״מ" יזוהו
// קיפול אותיות סופיות (ך→כ, ם→מ…) — כדי ש"תאריך חשבונית" יזוהה גם אם נכתב "תאריכחשבונית"
const foldFinal = (s: string) =>
  s.replace(/ך/g, "כ").replace(/ם/g, "מ").replace(/ן/g, "נ").replace(/ף/g, "פ").replace(/ץ/g, "צ");

const norm = (s: string) => foldFinal(s.replace(/[\s\u00a0().'"״׳`.,\-–_]/g, "")).toLowerCase();

const RAW_HEADER_ALIASES: Record<string, keyof RawInvoiceRecord> = {
  "מספרקובץ": "fileNumber",
  "תאריכקבלתהקובץ": "receivedDate",
  "תאריכקבלה": "receivedDate",
  "תאריךקובץ": "receivedDate",
  "receiveddate": "receivedDate",
  "שמהקובץ": "fileName",
  "filename": "fileName",
  "כותרתהמייל": "emailSubject",
  "כותרתמייל": "emailSubject",
  "נושאמייל": "emailSubject",
  "נושא": "emailSubject",
  "subject": "emailSubject",
  "שםלקוח": "clientName",
  "לקוח": "clientName",
  "customer": "clientName",
  "client": "clientName",
  "סטטוס": "status",
  "status": "status",
  "מספרחשבונית": "invoiceNumber",
  "מספרחש": "invoiceNumber",
  "invoicenumber": "invoiceNumber",
  "invoiceno": "invoiceNumber",
  "תאריכחשבונית": "invoiceDate",
  "invoicedate": "invoiceDate",
  "סכוםכוללמעמ": "totalWithVat",
  "סכוםחיוב": "totalWithVat",
  "סהכחיוב": "totalWithVat",
  "סכום": "totalWithVat",
  "סהכ": "totalWithVat",
  "amount": "totalWithVat",
  "total": "totalWithVat",
  "מטבע": "currency",
  "currency": "currency",
  "שםספק": "supplierName",
  "ספק": "supplierName",
  "supplier": "supplierName",
  "עמספק": "supplierVatId",
  "עמ": "supplierVatId",
  "מספרעוסק": "supplierVatId",
  "חפ": "supplierVatId",
  "vatid": "supplierVatId",
  "מספרהקצאה": "allocationNumber",
  "הקצאה": "allocationNumber",
  "allocation": "allocationNumber",
  "פקודתיומן": "journalEntry",
  "יומן": "journalEntry",
  "journal": "journalEntry",
  "קטגוריה": "existingCategory",
  "category": "existingCategory",
  "תתקטגוריה": "existingSub",
  "קטגוריתמשנה": "existingSub",
  "subcategory": "existingSub",
  // וריאנטים נוספים של עמודת תאריך החשבונית
  "תאריכהחשבונית": "invoiceDate",
  "תאריך": "invoiceDate",
  "date": "invoiceDate",
};

// טבלת חיפוש מנורמלת — האותיות הסופיות מקופלות גם במפתחות וגם בכותרות הנכנסות
const HEADER_ALIASES: Record<string, keyof RawInvoiceRecord> = Object.fromEntries(
  Object.entries(RAW_HEADER_ALIASES).map(([k, v]) => [norm(k), v]),
) as Record<string, keyof RawInvoiceRecord>;

function cellToString(v: unknown): string {
  if (v === null || v === undefined) return "";
  if (v instanceof Date && !Number.isNaN(v.getTime())) {
    const y = v.getFullYear();
    const m = String(v.getMonth() + 1).padStart(2, "0");
    const d = String(v.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }
  return String(v).trim();
}

function mapHeaderRow(cells: unknown[]): {
  fields: (keyof RawInvoiceRecord | null)[];
  supplierCol: number;
} {
  const fields: (keyof RawInvoiceRecord | null)[] = [];
  let supplierCol = -1;
  let noteCount = 0;
  cells.forEach((c, i) => {
    const key = norm(cellToString(c));
    if (!key) {
      fields.push(null);
      return;
    }
    // עמודת "הערה" מופיעה פעמיים במבנה המקורי — הראשונה note, השנייה note2
    if (key === "הערה" || key === "note" || key === "notes" || key === "remarks") {
      fields.push(noteCount === 0 ? "note" : "note2");
      noteCount += 1;
      return;
    }
    const f = HEADER_ALIASES[key];
    fields.push(f ?? null);
    if (f === "supplierName") supplierCol = i;
  });
  return { fields, supplierCol };
}

function recordsFromAoa(aoa: unknown[][]): RawInvoiceRecord[] {
  const grid = aoa.filter((r) => Array.isArray(r) && r.some((c) => cellToString(c) !== ""));
  if (grid.length === 0) throw new ImportParseError("הקובץ ריק — לא נמצאו שורות נתונים");

  // מאתרים שורת כותרת בחמש השורות הראשונות (קבצי Excel לעיתים פותחים בשורת כותרת עליונה)
  let headerIdx = -1;
  let fields: (keyof RawInvoiceRecord | null)[] = [];
  for (let i = 0; i < Math.min(grid.length, 6); i++) {
    const m = mapHeaderRow(grid[i]);
    if (m.supplierCol >= 0) {
      headerIdx = i;
      fields = m.fields;
      break;
    }
  }
  if (headerIdx < 0) {
    throw new ImportParseError(
      'לא זוהתה עמודת "שם ספק" בקובץ — ודאו שהעמודות תואמות את מבנה ה־CSV הצפוי',
    );
  }

  const records: RawInvoiceRecord[] = [];
  for (const row of grid.slice(headerIdx + 1)) {
    const rec = emptyRecord();
    fields.forEach((f, i) => {
      if (f) rec[f] = cellToString(row[i]);
    });
    if (rec.supplierName || rec.invoiceNumber || rec.totalWithVat) records.push(rec);
  }
  return records;
}

/* ---------------- קריאת קבצים ---------------- */

function parseCsv(file: File): Promise<RawInvoiceRecord[]> {
  return new Promise((resolve, reject) => {
    Papa.parse<string[]>(file, {
      skipEmptyLines: "greedy",
      complete: (res) => {
        try {
          resolve(recordsFromAoa(res.data as unknown[][]));
        } catch (e) {
          reject(e);
        }
      },
      error: (err: Error) =>
        reject(new ImportParseError(`שגיאה בקריאת ה־CSV: ${err.message}`)),
    });
  });
}

async function parseXlsx(file: File): Promise<RawInvoiceRecord[]> {
  try {
    // טעינה דינמית — SheetJS כבד ונדרש רק בעת העלאת Excel בפועל
    const XLSX = await import("xlsx");
    const buf = await file.arrayBuffer();
    const wb = XLSX.read(buf, { type: "array", cellDates: true });
    const firstSheet = wb.SheetNames[0];
    if (!firstSheet) throw new ImportParseError("הקובץ ריק — אין גיליונות עבודה");
    const aoa = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[firstSheet], {
      header: 1,
      defval: "",
    });
    return recordsFromAoa(aoa as unknown[][]);
  } catch (e) {
    if (e instanceof ImportParseError) throw e;
    throw new ImportParseError("נכשלה קריאת קובץ ה־Excel — ודאו שהקובץ תקין");
  }
}

export function parseInvoiceFile(file: File): Promise<RawInvoiceRecord[]> {
  const name = file.name.toLowerCase();
  if (name.endsWith(".csv")) return parseCsv(file);
  if (name.endsWith(".xlsx") || name.endsWith(".xls")) return parseXlsx(file);
  return Promise.reject(
    new ImportParseError("סוג קובץ לא נתמך — יש להעלות CSV, XLSX או XLS בלבד"),
  );
}

/* ---------------- נרמול ערכים ---------------- */

export function toISODate(s: string): string {
  const v = s.trim();
  if (!v) return "";
  const iso = v.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const dmy = v.match(/^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{2,4})$/);
  if (dmy) {
    let dd = parseInt(dmy[1], 10);
    let mm = parseInt(dmy[2], 10);
    let yy = parseInt(dmy[3], 10);
    // עברית: יום/חודש/שנה — אם הרכיב הראשון גדול מ־12 הוא בהכרח היום
    if (dd <= 12 && mm > 12) {
      const t = dd;
      dd = mm;
      mm = t;
    }
    if (yy < 100) yy += yy < 50 ? 2000 : 1900;
    if (mm >= 1 && mm <= 12 && dd >= 1 && dd <= 31) {
      return `${yy}-${String(mm).padStart(2, "0")}-${String(dd).padStart(2, "0")}`;
    }
  }
  return v; // נשמר כפי שהופיע בקובץ
}

export function parseAmount(v: string): number {
  let s = v.trim();
  if (!s) return 0;
  let negative = false;
  if (/^\(.*\)$/.test(s)) {
    negative = true;
    s = s.slice(1, -1);
  }
  s = s
    .replace(/[₪$€£]/g, "")
    .replace(/ש"ח/g, "")
    .replace(/(NIS|ILS|USD|EUR)/gi, "")
    .replace(/\s/g, "");
  if (!s) return 0;
  if (s.includes(".") && s.includes(",")) {
    s = s.replace(/,/g, ""); // פסיק = מפריד אלפים
  } else if (s.includes(",")) {
    if (/^-?\d{1,3}(,\d{3})+$/.test(s)) s = s.replace(/,/g, "");
    else s = s.replace(",", "."); // פסיק עשרוני
  }
  const n = parseFloat(s);
  if (Number.isNaN(n)) return 0;
  return negative ? -n : n;
}

function normalizeCurrency(c: string): string {
  const s = c.trim();
  if (!s || s === "₪" || s === 'ש"ח' || /^(NIS|ILS)$/i.test(s)) return "ILS";
  if (s === "$" || /^USD$/i.test(s)) return "USD";
  if (s === "€" || /^EUR$/i.test(s)) return "EUR";
  return s.toUpperCase();
}

/* ---------------- בניית שורות חשבונית ---------------- */

/**
 * בניית InvoiceRow מהרשומות המיובאות:
 * 1. קטגוריה קיימת בקובץ → File-Import, ביטחון 100%
 * 2. אחרת — מילון הלמידה (דרך classifyRow) גובר על חוקים אוטומטיים
 * 3. אין התאמה → לא מסווג (דורש בדיקה)
 */
export function buildInvoicesFromRecords(
  records: RawInvoiceRecord[],
  mappings: Record<string, LearnedMapping>,
): { rows: InvoiceRow[]; stats: ImportStats } {
  const stats: ImportStats = {
    total: 0,
    fromFile: 0,
    learned: 0,
    auto: 0,
    vat: 0,
    fileHint: 0,
    unclassified: 0,
    skipped: 0,
  };
  const rows: InvoiceRow[] = [];
  const stamp = Date.now().toString(36);

  records.forEach((rec, idx) => {
    const supplier = rec.supplierName.trim();
    if (!supplier) {
      stats.skipped += 1;
      return;
    }

    // נרמול ע.מ. — ספרות בלבד, כך ש"51-240-8339" ו"512408339" יזוהו כאחד
    const cleanVat = normalizeVatId(rec.supplierVatId);

    let classification: Classification;
    const fileCat = rec.existingCategory.trim();
    if (fileCat) {
      classification = {
        category: fileCat,
        subCategory: rec.existingSub.trim(),
        confidence: 100,
        source: "File-Import",
      };
      stats.fromFile += 1;
    } else {
      classification = classifyRow(supplier, mappings, cleanVat, rec.fileName);
      if (classification.source === null) stats.unclassified += 1;
      else if (classification.source === "Auto-Rule") stats.auto += 1;
      else if (classification.source === "VAT-Registry") stats.vat += 1;
      else if (classification.source === "File-Name") stats.fileHint += 1;
      else stats.learned += 1;
    }

    rows.push({
      id: `imp-${stamp}-${idx}`,
      fileNumber: rec.fileNumber || String(idx + 1),
      receivedDate: toISODate(rec.receivedDate),
      fileName: rec.fileName,
      emailSubject: rec.emailSubject,
      clientName: rec.clientName || "—",
      note: rec.note,
      status: rec.status || "נקלט",
      note2: rec.note2,
      invoiceNumber: rec.invoiceNumber || "—",
      invoiceDate: toISODate(rec.invoiceDate),
      totalWithVat: parseAmount(rec.totalWithVat),
      currency: normalizeCurrency(rec.currency),
      supplierName: supplier,
      supplierVatId: rec.supplierVatId,
      vatId: cleanVat,
      allocationNumber: rec.allocationNumber || "—",
      journalEntry: rec.journalEntry || "—",
      ...classification,
    });
    stats.total += 1;
  });

  return { rows, stats };
}
