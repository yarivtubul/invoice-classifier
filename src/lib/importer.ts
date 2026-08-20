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
  web: number;
  fileNameHits: number;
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

const EMPTY_RECORD: RawInvoiceRecord = {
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
};

/* ---------------- זיהוי כותרות עמודות ---------------- */

// נרמול: רווחים, נקודות, סוגריים, גרשיים וכו' — כדי ש"ע.מ. (ספק)" ו"סכום כולל מע״מ" יזוהו
const norm = (s: string) =>
  s
    .replace(/[\s\u00a0().'"״׳`.,\-–_]/g, "")
    .toLowerCase()
    // קיפול צורות סופיות: "תאריך" ≡ "תאריכ" — קריטי להתאמת כותרות בעברית
    .replace(/ך/g, "כ")
    .replace(/ם/g, "מ")
    .replace(/ן/g, "נ")
    .replace(/ף/g, "פ")
    .replace(/ץ/g, "צ");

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
  "תאריךהחשבונית": "invoiceDate",
  "תאריך": "invoiceDate",
  "invoicedate": "invoiceDate",
  "date": "invoiceDate",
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
};

// המפתחות עוברים את אותו קיפול שחל על הכותרות הנכנסות — התאמה דו-צדדית
const HEADER_ALIASES: Record<string, keyof RawInvoiceRecord> = Object.fromEntries(
  Object.entries(RAW_HEADER_ALIASES).map(([k, v]) => [norm(k), v]),
);

function cellToString(v: unknown): string {
  if (v === null || v === undefined) return "";
  if (v instanceof Date && !Number.isNaN(v.getTime())) {
    return v.toISOString().slice(0, 10);
  }
  return String(v).trim();
}

// ---------------- נרמול ערכים ----------------

/** המרת תאריך ל-ISO (YYYY-MM-DD). תומך ב-ISO, DD/MM/YYYY (עם זיהוי יום/חודש), ותאריכי Excel */
export function toISODate(s: string): string {
  const v = s.trim();
  if (!v) return "";
  const iso = v.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  // מספר סידורי של Excel
  if (/^\d{5}(\.\d+)?$/.test(v)) {
    const n = parseFloat(v);
    if (n > 25000 && n < 60000) {
      const d = new Date(Math.round((n - 25569) * 86400 * 1000));
      if (!Number.isNaN(d.getTime())) return d.toISOString().slice(0, 10);
    }
  }
  const dmy = v.match(/^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{2,4})$/);
  if (dmy) {
    let dd = parseInt(dmy[1], 10);
    let mm = parseInt(dmy[2], 10);
    let yy = parseInt(dmy[3], 10);
    // עברית: יום/חודש/שנה — אם הרכיב הראשון גדול מ-12 הוא בהכרח היום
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

// ---------------- פענוח קבצים ----------------

/** זיהוי שורת הכותרת: מחפשים את השורה הראשונה שמכילה לפחות 3 כותרות מוכרות */
function findHeaderRowIndex(rows: string[][]): number {
  for (let i = 0; i < Math.min(rows.length, 8); i++) {
    const hits = rows[i].filter((cell) => HEADER_ALIASES[norm(cellToString(cell))] !== undefined).length;
    if (hits >= 3) return i;
  }
  return 0;
}

function recordsFromMatrix(rows: unknown[][]): RawInvoiceRecord[] {
  const strRows = rows.map((r) => r.map(cellToString));
  const headerIdx = findHeaderRowIndex(strRows);
  const header = strRows[headerIdx].map((h) => HEADER_ALIASES[norm(h)]);
  const records: RawInvoiceRecord[] = [];
  for (let i = headerIdx + 1; i < strRows.length; i++) {
    const row = strRows[i];
    if (row.every((c) => !c)) continue;
    const rec: RawInvoiceRecord = { ...EMPTY_RECORD };
    let seenNote = false;
    row.forEach((cell, colIdx) => {
      const field = header[colIdx];
      if (!field) return;
      if (field === "note") {
        // עמודת "הערה" כפולה ב-CSV המקורי: הראשונה → note, השנייה → note2
        if (!seenNote) {
          rec.note = cell;
          seenNote = true;
        } else {
          rec.note2 = cell;
        }
        return;
      }
      (rec as unknown as Record<string, string>)[field] = cell;
    });
    records.push(rec);
  }
  return records;
}

function parseCsv(text: string): RawInvoiceRecord[] {
  const result = Papa.parse<string[]>(text, { skipEmptyLines: "greedy" });
  return recordsFromMatrix(result.data);
}

async function parseXlsx(file: File): Promise<RawInvoiceRecord[]> {
  const XLSX = await import("xlsx");
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: "array", cellDates: true });
  const sheet = wb.Sheets[wb.SheetNames[0]];
  if (!sheet) throw new ImportParseError("הקובץ אינו מכיל גיליונות");
  const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: "" });
  return recordsFromMatrix(matrix);
}

export async function parseInvoiceFile(file: File): Promise<RawInvoiceRecord[]> {
  const name = file.name.toLowerCase();
  if (name.endsWith(".csv")) {
    const text = await file.text();
    return parseCsv(text);
  }
  if (name.endsWith(".xlsx") || name.endsWith(".xls")) {
    return parseXlsx(file);
  }
  throw new ImportParseError("סוג קובץ לא נתמך — יש להעלות CSV, XLSX או XLS בלבד");
}

// ---------------- בניית שורות חשבונית מסווגות ----------------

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
    web: 0,
    fileNameHits: 0,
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
      else if (classification.source === "Web-Lookup") stats.web += 1;
      else if (classification.source === "File-Name") stats.fileNameHits += 1;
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
