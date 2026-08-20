import { formatDate, type InvoiceRow } from "./classifier";

export interface ExportOptions {
  classifiedOnly: boolean;
  includeOriginal: boolean;
  includeClassification: boolean;
}

interface ColDef {
  header: string;
  width: number;
  numFmt?: string;
  value: (r: InvoiceRow) => string | number;
}

/** 16 עמודות המקור מה-CSV (כולל שתי עמודות "הערה") */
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

export interface ExportResult {
  fileName: string;
  rowCount: number;
}

export async function exportInvoicesToExcel(
  rows: InvoiceRow[],
  opts: ExportOptions,
): Promise<ExportResult> {
  const ExcelJS = await import("exceljs");

  const cols: ColDef[] = [
    ...(opts.includeOriginal ? ORIGINAL_COLS : []),
    ...(opts.includeClassification ? CLASSIFICATION_COLS : []),
  ];

  const data = opts.classifiedOnly ? rows.filter((r) => r.category) : rows;

  const wb = new ExcelJS.Workbook();
  wb.creator = "מסווג חשבוניות";
  const ws = wb.addWorksheet("חשבוניות", { views: [{ rightToLeft: true }] });

  ws.columns = cols.map((c) => ({ header: c.header, width: c.width, key: c.header }));

  data.forEach((r) => {
    const values = cols.map((c) => c.value(r));
    const row = ws.addRow(values);
    const conf = r.category ? r.confidence : 0;
    let fill: string | null = null;
    if (r.category) {
      if (conf >= 90) fill = "E4F2E7"; // ירוק
      else if (conf >= 60) fill = "FBEEDE"; // צהוב
      else fill = "F9E4E2"; // אדום
    }
    row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
      const def = cols[colNumber - 1];
      if (def.numFmt && typeof cell.value === "number") cell.numFmt = def.numFmt;
      cell.alignment = { vertical: "middle", horizontal: "right", wrapText: false };
      if (fill) {
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: `FF${fill}` } };
        cell.border = {
          top: { style: "thin", color: { argb: "FFD7DDD2" } },
          bottom: { style: "thin", color: { argb: "FFD7DDD2" } },
        };
      }
      // הדגשת תא הביטחון בגוון כהה יותר
      if (
        opts.includeClassification &&
        opts.includeOriginal &&
        colNumber === cols.length - 1 &&
        r.category
      ) {
        cell.font = { bold: true, color: { argb: "FF1B2A22" } };
      }
    });
  });

  // עיצוב שורת הכותרת: ירוק כהה, לבן מודגש, קו תחתון זהוב, הקפאה
  const headerRow = ws.getRow(1);
  headerRow.height = 26;
  headerRow.eachCell({ includeEmpty: true }, (cell) => {
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF143A2D" } };
    cell.font = { bold: true, color: { argb: "FFF9FAF6" }, size: 11 };
    cell.alignment = { vertical: "middle", horizontal: "center" };
    cell.border = {
      bottom: { style: "medium", color: { argb: "FFD9AB32" } },
    };
  });
  ws.views = [{ state: "frozen", ySplit: 1, rightToLeft: true }];

  if (ws.actualRowCount > 1) {
    ws.autoFilter = {
      from: { row: 1, column: 1 },
      to: { row: 1, column: cols.length },
    };
  }

  const d = new Date();
  const dateStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate(),
  ).padStart(2, "0")}`;
  const fileName = `חשבוניות_מסווגות_${dateStr}.xlsx`;

  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);

  return { fileName, rowCount: data.length };
}
