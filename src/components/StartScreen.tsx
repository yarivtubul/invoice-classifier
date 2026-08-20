import { useMemo, useRef, useState, type DragEvent } from "react";
import { buildSeedRows } from "../lib/data";
import { formatAmount, formatDate } from "../lib/classifier";

interface Props {
  onLoadSample: () => void;
  onFile: (file: File) => void;
  parsing: boolean;
}

const STEPS = [
  {
    n: "1",
    title: "מקליטים קובץ",
    desc: "CSV או XLSX של חשבוניות — סיווגים קיימים בקובץ נשמרים כ־File-Import",
  },
  {
    n: "2",
    title: "המנוע מסווג",
    desc: "מילון הלמידה תחילה, אחריו מרשם הע.מ., חוקים אוטומטיים וניתוח שם הקובץ",
  },
  {
    n: "3",
    title: "המילון לומד",
    desc: "כל עריכה ידנית נשמרת ב־localStorage ומשפרת את קליטת הקובץ הבא",
  },
];

export default function StartScreen({ onLoadSample, onFile, parsing }: Props) {
  const [dragOver, setDragOver] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const sample = useMemo(() => {
    const rows = buildSeedRows();
    return {
      total: rows.length,
      suppliers: new Set(rows.map((r) => r.supplierName)).size,
      unclassified: rows.filter((r) => !r.category).length,
      preview: rows.slice(0, 4),
    };
  }, []);

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file && !parsing) onFile(file);
  };

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-8 sm:px-6">
      <div className="relative">
        {/* חותמת "ממתין לנתונים" */}
        <div className="pointer-events-none absolute -top-3 left-6 z-10 hidden -rotate-6 select-none rounded-md border-[3px] border-dashed border-bad/60 px-4 py-1 font-display text-2xl tracking-wide text-bad/70 sm:block">
          ממתין לנתונים
        </div>

        <div className="grid gap-5 lg:grid-cols-[1.25fr_1fr]">
          {/* ======= אזור העלאה ראשי ======= */}
          <div
            className="anim-rise relative overflow-hidden rounded-lg border border-line bg-card shadow-card"
            style={{ animationDelay: "0.05s" }}
          >
            <div className="border-b border-line bg-pine-900 px-6 py-4 text-white">
              <h2 className="font-display text-4xl leading-9">טעינת חשבוניות מ־CSV / XLSX</h2>
              <p className="mt-0.5 text-xs text-pine-200">
                עמודות צפויות: מספר קובץ, תאריך קבלה, שם ספק, סכום כולל מע״מ, קטגוריה (אופציונלי) ועוד
              </p>
            </div>

            <div className="p-6">
              <div
                onClick={() => !parsing && inputRef.current?.click()}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOver(true);
                }}
                onDragLeave={() => setDragOver(false)}
                onDrop={handleDrop}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if ((e.key === "Enter" || e.key === " ") && !parsing) inputRef.current?.click();
                }}
                className={`flex cursor-pointer flex-col items-center rounded-lg border-2 border-dashed px-6 py-10 text-center transition-all duration-200 ${
                  dragOver
                    ? "scale-[1.01] border-gold-500 bg-gold-100/70"
                    : "border-pine-300/80 bg-pine-50/40 hover:border-pine-400 hover:bg-pine-50"
                } ${parsing ? "pointer-events-none" : ""}`}
              >
                <input
                  ref={inputRef}
                  type="file"
                  accept=".csv,.xlsx,.xls"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) onFile(f);
                    e.target.value = "";
                  }}
                />

                {parsing ? (
                  <>
                    <svg className="anim-spin w-12 h-12 text-pine-500" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                      <path d="M12 3a9 9 0 1 0 9 9" />
                    </svg>
                    <div className="mt-4 font-display text-3xl text-pine-700">מנתח את הקובץ…</div>
                    <div className="mt-1 text-xs text-ink-soft">זיהוי עמודות · נרמול תאריכים וסכומים · הצלבה מול מילון הלמידה</div>
                  </>
                ) : (
                  <>
                    <span
                      className={`flex h-16 w-16 items-center justify-center rounded-full border-2 transition-colors ${
                        dragOver ? "border-gold-500 bg-gold-400 text-pine-950" : "border-pine-300 bg-card text-pine-600"
                      }`}
                    >
                      <svg className="w-8 h-8" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M12 15V4m0 0 4 4m-4-4L8 8" />
                        <path d="M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3" />
                      </svg>
                    </span>
                    <div className="mt-4 font-display text-3xl text-pine-800">
                      {dragOver ? "שחררו את הקובץ כאן" : "גררו את קובץ החשבוניות לכאן"}
                    </div>
                    <div className="mt-1 text-xs text-ink-soft">
                      קטגוריות קיימות בקובץ יישמרו · ספקים מהמילון וממרשם הע.מ. יסווגו אוטומטית · השאר יסומנו לבדיקה
                    </div>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        inputRef.current?.click();
                      }}
                      className="mt-5 rounded-md bg-gold-400 px-6 py-2.5 text-sm font-extrabold text-pine-950 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:bg-gold-300 hover:shadow-lg active:translate-y-0"
                    >
                      📤 עיון בקבצים
                    </button>
                    <div className="mt-4 flex items-center gap-1.5">
                      {["CSV", "XLSX", "XLS"].map((f) => (
                        <span key={f} className="rounded border border-line bg-card px-2 py-0.5 font-display text-sm text-pine-600">
                          {f}
                        </span>
                      ))}
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* ======= כרטיס הדגמה ======= */}
          <div
            className="anim-rise flex flex-col overflow-hidden rounded-lg border border-line bg-card shadow-card"
            style={{ animationDelay: "0.12s" }}
          >
            <div className="border-b border-line bg-pine-50/70 px-6 py-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-3xl leading-8 text-pine-800">או התחילו עם ההדגמה</h3>
                <span className="rounded-full border border-pine-300 bg-pine-100 px-2.5 py-0.5 font-display text-lg leading-6 text-pine-700" dir="ltr">
                  LIST.csv
                </span>
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5 text-[11px] font-bold">
                <span className="rounded-full bg-pine-100 px-2.5 py-1 text-pine-700">{sample.total} חשבוניות</span>
                <span className="rounded-full bg-pine-100 px-2.5 py-1 text-pine-700">{sample.suppliers} ספקים</span>
                <span className="rounded-full bg-[#f9e4e2] px-2.5 py-1 text-bad">{sample.unclassified} דורשות בדיקה</span>
              </div>
            </div>

            <div className="thin-scroll flex-1 overflow-x-auto">
              <table className="w-full text-xs">
                <tbody>
                  {sample.preview.map((r, i) => (
                    <tr key={r.id} className={`border-b border-line/60 ${i % 2 === 1 ? "bg-pine-50/40" : ""}`}>
                      <td className="whitespace-nowrap px-4 py-2 text-ink-soft tabular-nums">{formatDate(r.invoiceDate)}</td>
                      <td className="max-w-[140px] truncate px-2 py-2 font-bold">{r.supplierName}</td>
                      <td className="whitespace-nowrap px-2 py-2 tabular-nums">{formatAmount(r.totalWithVat, r.currency)}</td>
                      <td className="whitespace-nowrap px-4 py-2">
                        {r.category ? (
                          <span className="rounded bg-pine-100 px-2 py-0.5 font-bold text-pine-800">{r.category}</span>
                        ) : (
                          <span className="rounded bg-[#f9e4e2] px-2 py-0.5 font-bold text-bad">ללא סיווג</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="bg-gradient-to-b from-transparent to-card px-4 py-2 text-center text-[11px] text-ink-soft">
                · · · ועוד {sample.total - sample.preview.length} שורות
              </div>
            </div>

            <div className="border-t border-line p-4">
              <button
                onClick={onLoadSample}
                className="w-full rounded-md bg-pine-600 px-5 py-3 text-sm font-extrabold text-white shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:bg-pine-500 hover:shadow-lg active:translate-y-0"
              >
                📥 טען את LIST.csv
              </button>
            </div>
          </div>
        </div>

        {/* ======= איך זה עובד ======= */}
        <div
          className="anim-rise mt-6 flex flex-col items-stretch gap-4 rounded-lg border border-line bg-card px-6 py-5 shadow-card sm:flex-row sm:items-center"
          style={{ animationDelay: "0.2s" }}
        >
          {STEPS.map((s, i) => (
            <div key={s.n} className="flex flex-1 items-center gap-4">
              <div className="flex min-w-0 items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-2 border-gold-400 bg-pine-900 font-display text-2xl text-gold-300">
                  {s.n}
                </span>
                <div className="min-w-0">
                  <div className="text-sm font-extrabold text-pine-800">{s.title}</div>
                  <div className="text-[11px] leading-4 text-ink-soft">{s.desc}</div>
                </div>
              </div>
              {i < STEPS.length - 1 && (
                <div className="hidden h-0 flex-1 border-t-2 border-dashed border-pine-200 sm:block" />
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
