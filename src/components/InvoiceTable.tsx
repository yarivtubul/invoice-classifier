import { useMemo, useState } from "react";
import {
  CATEGORIES,
  CATEGORY_NAMES,
  SOURCE_META,
  confidenceTone,
  toneStyles,
  formatAmount,
  formatDate,
  type ClassificationSource,
  type InvoiceRow,
} from "../lib/classifier";
import { classifyByVatId } from "../lib/vatMatcher";
import { classifyByFileName } from "../lib/fileClassifier";

/* ---------- אייקונים ---------- */

function IconSearch({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </svg>
  );
}

function IconUser({ className = "w-3.5 h-3.5" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="8" r="4" />
      <path d="M4.5 20.5c0-3.8 3.4-6 7.5-6s7.5 2.2 7.5 6" />
    </svg>
  );
}

function SourceIcon({ source }: { source: ClassificationSource }) {
  const cls = "w-3.5 h-3.5";
  switch (source) {
    case "Auto-Rule":
      return (
        <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M13 2 4.5 13.5H11L9.5 22 19 10h-6.5L13 2Z" />
        </svg>
      );
    case "Web-Lookup":
      return (
        <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
          <circle cx="12" cy="12" r="9" />
          <path d="M3 12h18M12 3c3 3.6 3 14.4 0 18M12 3c-3 3.6-3 14.4 0 18" />
        </svg>
      );
    case "Learned-Manual":
      return <span className="text-[13px] leading-none">🧠</span>;
    case "Learned-Manual-Updated":
      return <span className="text-[13px] leading-none">✏️</span>;
    case "Learned-Web":
      return <span className="text-[13px] leading-none">🌐</span>;
    case "Manual-Override":
      return (
        <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 20h9" />
          <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5Z" />
        </svg>
      );
    case "File-Import":
      return (
        <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8l-5-5Z" />
          <path d="M14 3v5h5M12 11v6m0-6-2.5 2.5M12 11l2.5 2.5" />
        </svg>
      );
    case "File-Name":
      return (
        <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8l-5-5Z" />
          <path d="M14 3v5h5" />
          <path d="m11.5 10-2.8 6M10.3 14.2h2.4" />
          <circle cx="14.5" cy="14.2" r="0.4" fill="currentColor" />
        </svg>
      );
  }
}

/* ---------- תאי עזר ---------- */

function ConfidenceCell({ value }: { value: number }) {
  if (value <= 0) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-dashed border-bad/50 bg-bad/5 px-2.5 py-1 text-xs font-bold text-bad">
        <span className="w-1.5 h-1.5 rounded-full bg-bad" />
        לא סווג
      </span>
    );
  }
  const tone = confidenceTone(value);
  const s = toneStyles(tone);
  return (
    <div className="w-24">
      <div className={`flex items-center justify-between rounded-t-md border ${s.pill} px-2 py-0.5`}>
        <span className={`font-display text-lg leading-6 ${s.text}`}>{value}%</span>
        <span className={`h-1.5 w-1.5 rounded-full ${s.bar}`} />
      </div>
      <div className="h-1 rounded-b-md bg-line/70 overflow-hidden">
        <div
          className={`conf-bar h-full ${s.bar}`}
          style={{ width: `${value}%`, animationDelay: "0.15s" }}
        />
      </div>
    </div>
  );
}

/* ---------- טבלה ---------- */

interface Props {
  rows: InvoiceRow[];
  flashIds: Set<string>;
  searchingId: string | null;
  onClassify: (rowId: string, category: string, subCategory: string) => void;
  onSearch: (row: InvoiceRow) => void;
  clients: string[];
  clientFilter: string;
  onClientFilterChange: (client: string) => void;
}

type Filter = "all" | "unclassified" | "review" | "solid" | "learned";

const FILTERS: { key: Filter; label: string }[] = [
  { key: "all", label: "הכול" },
  { key: "unclassified", label: "לא סווג" },
  { key: "review", label: "דורש בדיקה" },
  { key: "solid", label: "סיווג ודאי" },
  { key: "learned", label: "ממילון הלמידה" },
];

export default function InvoiceTable({
  rows,
  flashIds,
  searchingId,
  onClassify,
  onSearch,
  clients,
  clientFilter,
  onClientFilterChange,
}: Props) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");

  const counts = useMemo(
    () => ({
      all: rows.length,
      unclassified: rows.filter((r) => !r.category).length,
      review: rows.filter((r) => r.confidence > 0 && r.confidence < 60).length,
      solid: rows.filter((r) => r.confidence >= 90).length,
      learned: rows.filter(
        (r) =>
          r.source === "Learned-Manual" ||
          r.source === "Learned-Manual-Updated" ||
          r.source === "Learned-Web" ||
          r.source === "Manual-Override",
      ).length,
    }),
    [rows],
  );

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    const effClient = clientFilter !== "all" && clients.includes(clientFilter) ? clientFilter : "all";
    return rows.filter((r) => {
      if (effClient !== "all" && r.clientName !== effClient) return false;
      switch (filter) {
        case "unclassified":
          if (r.category) return false;
          break;
        case "review":
          if (!(r.confidence > 0 && r.confidence < 60)) return false;
          break;
        case "solid":
          if (r.confidence < 90) return false;
          break;
        case "learned":
          if (
            r.source !== "Learned-Manual" &&
            r.source !== "Learned-Manual-Updated" &&
            r.source !== "Learned-Web" &&
            r.source !== "Manual-Override"
          )
            return false;
          break;
      }
      if (!q) return true;
      return (
        r.supplierName.toLowerCase().includes(q) ||
        r.clientName.toLowerCase().includes(q) ||
        r.vatId.includes(q) ||
        r.supplierVatId.toLowerCase().includes(q) ||
        r.invoiceNumber.toLowerCase().includes(q) ||
        r.fileName.toLowerCase().includes(q) ||
        r.emailSubject.toLowerCase().includes(q) ||
        r.category.includes(q) ||
        r.subCategory.includes(q)
      );
    });
  }, [rows, query, filter, clientFilter, clients]);

  const subsFor = (category: string) => CATEGORIES[category] ?? [];

  return (
    <section className="anim-rise rounded-lg border border-line bg-card shadow-card overflow-hidden" style={{ animationDelay: "0.15s" }}>
      {/* שורת כלים */}
      <div className="flex flex-col gap-3 border-b border-line bg-pine-50/60 px-4 py-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="relative w-full lg:w-80">
          <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-ink-soft">
            <IconSearch />
          </span>
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="חיפוש ספק, לקוח, חשבונית, קובץ…"
            className="w-full rounded-md border border-line bg-card py-2 pr-9 pl-3 text-sm outline-none transition focus:border-pine-400 focus:ring-2 focus:ring-pine-200"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <label className="flex items-center gap-1.5">
            <span className="flex items-center gap-1 text-[11px] font-bold text-ink-soft">
              <IconUser className="w-3.5 h-3.5 text-gold-600" />
              לקוח:
            </span>
            <select
              value={clientFilter}
              onChange={(e) => onClientFilterChange(e.target.value)}
              className={`ledger-select max-w-44 rounded-md border bg-card py-1.5 pr-2 pl-6 text-xs font-bold outline-none transition focus:border-pine-400 focus:ring-2 focus:ring-pine-200 ${
                clientFilter !== "all" ? "border-gold-500 text-gold-700" : "border-line text-ink"
              }`}
            >
              <option value="all">הכול</option>
              {clients.map((c) => (
                <option key={c} value={c} className="text-ink">
                  {c}
                </option>
              ))}
            </select>
          </label>
          <span className="hidden h-4 w-px bg-line sm:block" />
        <div className="flex flex-wrap items-center gap-1.5">
          {FILTERS.map((f) => {
            const active = filter === f.key;
            return (
              <button
                key={f.key}
                onClick={() => setFilter(f.key)}
                className={`rounded-full border px-3 py-1 text-xs font-bold transition-all duration-200 ${
                  active
                    ? "border-pine-700 bg-pine-700 text-white shadow-sm"
                    : "border-line bg-card text-ink-soft hover:border-pine-300 hover:text-pine-700"
                }`}
              >
                {f.label}
                <span className={`font-display ms-1.5 text-sm ${active ? "text-gold-300" : "text-pine-500"}`}>
                  {counts[f.key]}
                </span>
              </button>
            );
          })}
        </div>
        </div>
      </div>

      {/* הטבלה */}
      <div className="thin-scroll overflow-x-auto">
        <table className="w-full min-w-[1100px] border-collapse text-sm">
          <thead>
            <tr className="sticky top-0 z-10 bg-pine-900 text-pine-100">
              {["תאריך חשבונית", "לקוח", "ספק", "חיפוש", "סכום כולל מע״מ", "קטגוריה", "תת־קטגוריה", "ביטחון", "מקור"].map((h, i) => (
                <th
                  key={h}
                  className={`whitespace-nowrap px-4 py-3 text-xs font-bold tracking-wide ${
                    i === 4 ? "text-left" : "text-right"
                  }`}
                >
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {visible.map((r, idx) => {
              const learned =
                r.source === "Learned-Manual" ||
                r.source === "Learned-Web" ||
                r.source === "Learned-Manual-Updated";
              const unclassified = !r.category;
              const vatHit = r.vatId ? classifyByVatId(r.vatId) : null;
              const correctedName =
                vatHit && vatHit.supplierName !== r.supplierName ? vatHit.supplierName : null;
              return (
                <tr
                  key={r.id}
                  className={`anim-row group border-b border-line/70 transition-colors duration-150 hover:bg-pine-50 ${
                    flashIds.has(r.id) ? "anim-flash" : ""
                  } ${unclassified ? "bg-[#fdf3f0]" : idx % 2 === 1 ? "bg-pine-50/40" : "bg-card"}`}
                  style={{ animationDelay: `${Math.min(idx * 22, 500)}ms` }}
                >
                  <td className="whitespace-nowrap px-4 py-2.5 text-right align-top" style={{ minWidth: 100 }}>
                    <span className={`text-base font-medium ${r.invoiceDate ? "text-gray-900" : "text-gray-400"}`}>
                      {formatDate(r.invoiceDate)}
                    </span>
                  </td>
                  <td className="px-4 py-2.5 align-top">
                    {r.clientName ? (
                      <div className="flex max-w-[150px] items-center gap-1.5 rounded-md bg-gold-100/50 px-2 py-1">
                        <IconUser className="w-3.5 h-3.5 shrink-0 text-gold-600" />
                        <span
                          className="truncate text-[13px] font-semibold text-ink"
                          title={r.clientName.length > 20 ? r.clientName : undefined}
                        >
                          {r.clientName}
                        </span>
                      </div>
                    ) : (
                      <span className="text-xs text-ink-soft/60">—</span>
                    )}
                  </td>
                  <td className="px-4 py-2.5 align-top">
                    <div className="flex items-start gap-1.5">
                      <div>
                        <div className="font-bold leading-5">
                          {r.supplierName}
                          {learned && (
                            <span
                            title={
                              r.source === "Learned-Web"
                                ? "הספק נלמד מחיפוש אינטרנט ונשמר במילון"
                                : r.source === "Learned-Manual-Updated"
                                  ? "הספק עודכן מעריכה במילון הלמידה"
                                  : "הספק נלמד ידנית ונשמר במילון"
                            }
                            className="ms-1.5 inline-flex translate-y-[-1px] items-center rounded-full border border-gold-400 bg-gold-100 px-1.5 pb-0.5 font-display text-sm leading-4 text-gold-700"
                          >
                            {r.source === "Learned-Web"
                              ? "🌐 נלמד מהרשת"
                              : r.source === "Learned-Manual-Updated"
                                ? "✏️ עודכן מהמילון"
                                : "🧠 נלמד"}                            </span>
                          )}
                        </div>
                        {correctedName && (
                          <div
                            className="mt-0.5 inline-flex max-w-[300px] items-center gap-1 truncate rounded bg-[#eae6f3] px-1.5 py-0.5 text-[11px] font-bold text-[#5b4678]"
                            title={`השם בקובץ שובש — זוהה לפי ע.מ. ${r.vatId} במרשם הספקים`}
                          >
                            🔢 זוהה במרשם כ: {correctedName}
                          </div>
                        )}
                        <div className="mt-0.5 max-w-[300px] truncate text-[11px] text-ink-soft" title={`${r.fileName} · ${r.emailSubject}`}>
                          <span className="font-mono" dir="ltr">{r.fileName}</span> ·{" "}
                          <span dir="ltr" className="tabular-nums">ע.מ. {r.vatId || "—"}</span>
                        </div>
                      </div>
                    </div>
                  </td>
                  <td className="px-2 py-2.5 align-top">
                    <button
                      onClick={() => onSearch(r)}
                      disabled={searchingId === r.id}
                      title="חפש מידע על הספק באינטרנט"
                      aria-label={`חיפוש מידע על ${r.supplierName}`}
                      className={`group/search flex h-8 w-8 items-center justify-center rounded-full border transition-all duration-200 ${
                        searchingId === r.id
                          ? "border-pine-400 bg-pine-100 text-pine-600"
                          : "border-line bg-card text-ink-soft hover:-translate-y-0.5 hover:border-pine-400 hover:bg-pine-50 hover:text-pine-600 hover:shadow-md active:translate-y-0"
                      }`}
                    >
                      {searchingId === r.id ? (
                        <svg className="anim-spin w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
                          <path d="M12 3a9 9 0 1 0 9 9" />
                        </svg>
                      ) : (
                        <IconSearch className="w-4 h-4 transition-transform duration-200 group-hover/search:scale-110" />
                      )}
                    </button>
                  </td>
                  <td className="whitespace-nowrap px-4 py-2.5 text-left align-top">
                    <div className="font-display text-xl leading-6 tabular-nums">{formatAmount(r.totalWithVat, r.currency)}</div>
                    <div className="text-[11px] text-ink-soft" dir="ltr">
                      #{r.invoiceNumber} · {r.currency}
                    </div>
                  </td>
                  <td className="px-3 py-2.5 align-top">
                    <select
                      value={r.category}
                      onChange={(e) => {
                        const cat = e.target.value;
                        const sub = cat ? CATEGORIES[cat][0] : "";
                        onClassify(r.id, cat, sub);
                      }}
                      className={`ledger-select w-40 rounded-md border bg-card py-1.5 pr-2.5 pl-6 text-xs font-bold outline-none transition focus:ring-2 focus:ring-pine-200 ${
                        unclassified
                          ? "border-bad/50 text-bad focus:border-bad"
                          : "border-line text-ink hover:border-pine-300"
                      }`}
                    >
                      <option value="">— בחר קטגוריה —</option>
                      {CATEGORY_NAMES.map((c) => (
                        <option key={c} value={c} className="text-ink">
                          {c}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="px-3 py-2.5 align-top">
                    <select
                      value={r.subCategory}
                      disabled={!r.category}
                      onChange={(e) => onClassify(r.id, r.category, e.target.value)}
                      className={`ledger-select w-40 rounded-md border bg-card py-1.5 pr-2.5 pl-6 text-xs outline-none transition focus:ring-2 focus:ring-pine-200 disabled:cursor-not-allowed disabled:opacity-40 ${
                        unclassified ? "border-line/80 text-ink-soft" : "border-line text-ink hover:border-pine-300"
                      }`}
                    >
                      <option value="">— תת־קטגוריה —</option>
                      {subsFor(r.category).map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="px-4 py-2.5 align-top">
                    <ConfidenceCell value={r.confidence} />
                  </td>
                  <td className="px-4 py-2.5 align-top">
                    {r.source ? (
                      <div>
                        <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-bold ${SOURCE_META[r.source].chip}`}>
                          <SourceIcon source={r.source} />
                          {SOURCE_META[r.source].label}
                        </span>
                        {r.source === "File-Name" && (() => {
                          const kw = classifyByFileName(r.fileName)?.matchedKeywords ?? [];
                          return kw.length > 0 ? (
                            <div
                              className="mt-1 flex max-w-40 flex-wrap gap-1"
                              title={`מילות מפתח שנמצאו בשם הקובץ: ${kw.join(", ")}`}
                            >
                              {kw.slice(0, 3).map((k) => (
                                <span key={k} className="rounded bg-[#d5ebe7] px-1.5 py-0.5 text-[10px] font-bold text-[#1f5e57]">
                                  {k}
                                </span>
                              ))}
                              {kw.length > 3 && (
                                <span className="text-[10px] font-bold text-[#37857a]">+{kw.length - 3}</span>
                              )}
                            </div>
                          ) : null;
                        })()}
                      </div>
                    ) : (
                      <span className="text-[11px] font-bold text-ink-soft/60">ממתין לסיווג…</span>
                    )}
                  </td>
                </tr>
              );
            })}
            {visible.length === 0 && (
              <tr>
                <td colSpan={8} className="px-4 py-14 text-center">
                  <div className="font-display text-2xl text-ink-soft">אין חשבוניות תואמות</div>
                  <div className="mt-1 text-sm text-ink-soft/80">נסו לשנות את החיפוש או את המסנן</div>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="flex items-center justify-between border-t border-line bg-pine-50/60 px-4 py-2.5 text-xs text-ink-soft">
        <span>
          מציג <b className="font-display text-base text-pine-700">{visible.length}</b> מתוך{" "}
          <b className="font-display text-base text-pine-700">{rows.length}</b> חשבוניות
        </span>
        <span className="hidden sm:inline">שינוי קטגוריה נשמר במילון הלמידה ומתעדכן בכל החשבוניות של הספק</span>
      </div>
    </section>
  );
}
