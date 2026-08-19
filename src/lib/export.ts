// ============================================================
// ייצוא חשבוניות מסווגות לקובץ Excel (.xlsx)
// RTL מלא · כותרות מודגשות · צבעי רקע לפי רמת ביטחון · רוחבי עמודות
// ============================================================

import { formatDate, type InvoiceRow } from "./classifier";

export interface ExportOptions {
  onlyClassified: boolean;
  includeOriginal: boolean;
  includeClassification: boolean;
}

export interface ExportResult {
  fileName: string;
  rowCount: number;
}

interface ColDef {
  header: string;
  width: number;
  numFmt?: string;
  value: (r: InvoiceRow) => string | number;
}

/** 16 עמודות המקור מה־CSV (כולל שתי עמודות "הערה") */
const ORIGINAL_COLS: ColDef[] = [
  { header: "מספר קובץ", width: 12, value: (r) => r.fileNumber },
  { header: "תאריך קבלת הקובץ", width: 17, value: (r) => formatDate(r.receivedDate) },
  { header: "שם הקובץ", width: 26, value: (r) => r.fileName },
  { header: "כותרת המייל", width: 30, value: (r) => r.emailSubject },
  { header: "שם לקוח", width: 16, value: (r) => r.clientName },
  { header: "הערה", width: 18, value: (r) => r.note },
  { header: "הערה (2)", width: 18, value: (r) => r.note2 },
  { header: "סטטוס", width: 12, value: (r) => r.status },
  { header: "מספר חשבונית", width: 14, value: (r) => r.invoiceNumber },
  { header: "תאריך חשבונית", width: 16, value: (r) => formatDate(r.invoiceDate) },
  { header: "סכום כולל מעמ", width: 14, numFmt: "#,##0.00", value: (r) => r.totalWithVat },
  { header: "מטבע", width: 8, value: (r) => r.currency },
  { header: "שם ספק", width: 28, value: (r) => r.supplierName },
  { header: "ע.מ. (ספק)", width: 14, value: (r) => r.supplierVatId },
  { header: "מספר הקצאה", width: 12, value: (r) => r.allocationNumber },
  { header: "פקודת יומן", width: 12, value: (r) => r.journalEntry },
];

/** עמודות הסיווג שנוספו על ידי המנוע */
const CLASSIFICATION_COLS: ColDef[] = [
  { header: "קטגוריה", width: 16, value: (r) => r.category },
  { header: "תת־קטגוריה", width: 18, value: (r) => r.subCategory },
  { header: "ביטחון (%)", width: 11, numFmt: '0"%"', value: (r) => (r.category ? r.confidence : "") },
  { header: "מקור סיווג", width: 22, value: (r) => r.source ?? "" },
];

export const ORIGINAL_COL_COUNT = ORIGINAL_COLS.length;
export const CLASSIFICATION_COL_COUNT = CLASSIFICATION_COLS.length;

/** גווני רקע לשורות לפי רמת הביטחון */
const ROW_TONES = {
  good: { fill: "FFE8F5EC", font: "FF15803D" }, // ירוק — 90 ומעלה
  warn: { fill: "FFFBF0DC", font: "FFB45309" }, // צהוב — 60 עד 89
  bad: { fill: "FFFBEAE7", font: "FFB91C1C" }, // אדום — מתחת ל־60
} as const;

export async function exportInvoicesToExcel(
  rows: InvoiceRow[],
  opts: ExportOptions,
): Promise<ExportResult> {
  // ייבוא דינמי — הספרייה נטענת רק בעת ייצוא בפועל
  const ExcelJS = (await import("exceljs")).default;

  const fileName = `חשבוניות_מסווגות_${new Date().toISOString().slice(0, 10)}.xlsx`;

  const cols: ColDef[] = [
    ...(opts.includeOriginal ? ORIGINAL_COLS : []),
    ...(opts.includeClassification ? CLASSIFICATION_COLS : []),
  ];

  const data = rows.filter((r) => (opts.onlyClassified ? Boolean(r.category) : true));

  const workbook = new ExcelJS.Workbook();
  workbook.creator = "מסווג החשבוניות";
  workbook.created = new Date();

  const sheet = workbook.addWorksheet("חשבוניות", {
    views: [{ rightToLeft: true, state: "frozen", ySplit: 1 }],
  });

  // הגדרת עמודות: כותרת, רוחב, פורמט מספר
  sheet.columns = cols.map((c, i) => ({
    header: c.header,
    key: `c${i}`,
    width: c.width,
    ...(c.numFmt ? { numFmt: c.numFmt } : {}),
  }));

  // עיצוב שורת הכותרת: ירוק כהה, טקסט לבן מודגש, קו תחתון זהוב
  const headerRow = sheet.getRow(1);
  headerRow.height = 26;
  headerRow.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: "FFFFFFFF" }, size: 11 };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1A4C3A" } };
    cell.alignment = { vertical: "middle", horizontal: "center", readingOrder: "rtl" };
    cell.border = { bottom: { style: "medium", color: { argb: "FFD9AB32" } } };
  });

  // שורות הנתונים + צביעה לפי ביטחון
  const confColIndex = opts.includeOriginal ? ORIGINAL_COLS.length : 0;
  data.forEach((r) => {
    const values: Record<string, string | number> = {};
    cols.forEach((c, i) => {
      values[`c${i}`] = c.value(r);
    });
    const row = sheet.addRow(values);
    row.height = 19;

    if (opts.includeClassification) {
      const tone = r.confidence >= 90 ? "good" : r.confidence >= 60 ? "warn" : "bad";
      const { fill, font } = ROW_TONES[tone];
      row.eachCell({ includeEmpty: false }, (cell) => {
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: fill } };
        cell.alignment = { vertical: "middle" };
      });
      // הדגשת תא הביטחון עצמו בטקסט כהה יותר (עמודה שלישית בקבוצת הסיווג)
      const confCell = row.getCell(confColIndex + 3);
      confCell.font = { bold: true, color: { argb: font } };
    }
  });

  // סינון מהיר מהכותרות
  sheet.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: Math.max(data.length + 1, 1), column: cols.length },
  };

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 2500);

  return { fileName, rowCount: data.length };
}
