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

interface Props {
  rows: InvoiceRow[];
  flashIds: Set<string>;
  searchingId: string | null;
  onClassify: (id: string, category: string, subCategory: string) => void;
  onSearch: (row: InvoiceRow) => void;
  clients: string[];
  clientFilter: string;
  onClientFilterChange: (v: string) => void;
}

type FilterKey = "all" | "unclassified" | "review" | "solid" | "learned";

const FILTERS: { key: FilterKey; label: string }[] = [
  { key: "all", label: "הכול" },
  { key: "unclassified", label: "לא מסווג" },
  { key: "review", label: "דורש בדיקה (<60)" },
  { key: "solid", label: "ביטחון ≥90" },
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
  const [filter, setFilter] = useState<FilterKey>("all");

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

  return (
    <section className="anim-rise overflow-hidden rounded-lg border border-line bg-card shadow-card" style={{ animationDelay: "0.15s" }}>
      {/* שורת כלים */}
      <div className="flex flex-wrap items-center gap-3 border-b border-line bg-pine-50/60 px-4 py-3">
        <div className="relative min-w-52 flex-1">
          <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-ink-soft">
            <IconSearch className="w-4 h-4" />
          </span>
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="חיפוש ספק, לקוח, ע.מ., חשבונית, קובץ…"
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
            {FILTERS.map((f) => (
              <button
                key={f.key}
                onClick={() => setFilter(f.key)}
                className={`rounded-full border px-3 py-1.5 text-xs font-bold transition-all duration-150 ${
                  filter === f.key
                    ? "border-pine-700 bg-pine-700 text-white shadow-sm"
                    : "border-line bg-card text-ink-soft hover:border-pine-300 hover:text-pine-700"
                }`}
              >
                {f.label}
                <span className={`ms-1.5 font-display text-sm ${filter === f.key ? "text-gold-300" : "text-pine-500"}`}>
                  {counts[f.key]}
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* טבלה */}
      <div className="thin-scroll overflow-x-auto">
        <table className="w-full min-w-[1100px] border-collapse text-sm">
          <thead className="bg-pine-900 text-pine-50">
            <tr>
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
                  style={{ animationDelay: `${Math.min(idx * 14, 280)}ms` }}
                >
                  <td className="whitespace-nowrap px-4 py-2.5 text-right align-top" style={{ minWidth: 100 }}>
                    <span className={`text-base font-medium ${r.invoiceDate ? "text-gray-900" : "text-gray-400"}`}>
                      {formatDate(r.invoiceDate)}
                    </span>
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 align-top">
                    {r.clientName && r.clientName !== "—" ? (
                      <div className="flex items-start gap-1.5 rounded-md bg-gold-100/50 py-0.5 pl-2 pr-1">
                        <span className="mt-0.5 text-gold-600">
                          <IconUser className="w-3.5 h-3.5" />
                        </span>
                        <span
                          className={`max-w-[150px] truncate text-xs font-bold text-pine-800 ${r.clientName.length > 20 ? "cursor-help" : ""}`}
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
                                  : "🧠 נלמד"}
                            </span>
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
                  <td className="px-2 py-2.5 align-top">
                    <select
                      value={r.category}
                      onChange={(e) => {
                        const cat = e.target.value;
                        onClassify(r.id, cat, cat ? CATEGORIES[cat][0] ?? "" : "");
                      }}
                      className={`ledger-select w-36 rounded-md border py-1.5 pr-2 pl-6 text-xs font-bold outline-none transition focus:border-pine-400 focus:ring-2 focus:ring-pine-200 ${
                        r.category ? "border-pine-200 bg-pine-50 text-pine-800" : "border-dashed border-bad/50 bg-card text-ink-soft"
                      }`}
                    >
                      <option value="">— בחר קטגוריה —</option>
                      {CATEGORY_NAMES.map((c) => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </select>
                  </td>
                  <td className="px-2 py-2.5 align-top">
                    <select
                      value={r.subCategory}
                      disabled={!r.category}
                      onChange={(e) => onClassify(r.id, r.category, e.target.value)}
                      className="ledger-select w-36 rounded-md border border-line bg-card py-1.5 pr-2 pl-6 text-xs outline-none transition focus:border-pine-400 focus:ring-2 focus:ring-pine-200 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      {(CATEGORIES[r.category] ?? []).map((s) => (
                        <option key={s} value={s}>{s}</option>
                      ))}
                    </select>
                  </td>
                  <td className="whitespace-nowrap px-4 py-2.5 align-top">
                    <ConfidenceCell value={r.confidence} classified={Boolean(r.category)} />
                  </td>
                  <td className="whitespace-nowrap px-4 py-2.5 align-top">
                    {r.source ? (
                      <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-bold ${SOURCE_META[r.source].chip}`}>
                        <SourceIcon source={r.source} className="w-3.5 h-3.5" />
                        {SOURCE_META[r.source].label}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-bad/40 bg-[#f9e4e2] px-2.5 py-1 text-[11px] font-bold text-bad">
                        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-bad" />
                        ממתין לסיווג
                      </span>
                    )}
                  </td>
                </tr>
              );
            })}
            {visible.length === 0 && (
              <tr>
                <td colSpan={9} className="px-4 py-14 text-center">
                  <div className="font-display text-3xl text-pine-700">אין תוצאות</div>
                  <p className="mt-1 text-sm text-ink-soft">נסו לשנות את החיפוש או את המסננים</p>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <footer className="flex items-center justify-between border-t border-line bg-pine-50/60 px-4 py-2 text-[11px] text-ink-soft">
        <span>
          מציג <b className="font-display text-sm text-pine-700">{visible.length}</b> מתוך{" "}
          <b className="font-display text-sm text-pine-700">{rows.length}</b> חשבוניות
        </span>
        <span className="flex items-center gap-3">
          <span className="flex items-center gap-1"><i className="h-2 w-2 rounded-full bg-good" /> ≥90%</span>
          <span className="flex items-center gap-1"><i className="h-2 w-2 rounded-full bg-warn" /> 60–89%</span>
          <span className="flex items-center gap-1"><i className="h-2 w-2 rounded-full bg-bad" /> &lt;60%</span>
        </span>
      </footer>
    </section>
  );
}

/* ---------- תאים ואייקונים ---------- */

function ConfidenceCell({ value, classified }: { value: number; classified: boolean }) {
  if (!classified) return <span className="text-xs text-ink-soft/60">—</span>;
  const tone = confidenceTone(value);
  const s = toneStyles(tone);
  return (
    <div className="w-24">
      <div className={`inline-block rounded-md border px-2 py-0.5 font-display text-xl leading-6 tabular-nums ${s.pill} ${s.text}`}>
        {value}%
      </div>
      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-line/70">
        <div className={`conf-bar h-full rounded-full ${s.bar}`} style={{ width: `${value}%` }} />
      </div>
    </div>
  );
}

function SourceIcon({ source, className = "w-3.5 h-3.5" }: { source: ClassificationSource; className?: string }) {
  const cls = className;
  switch (source) {
    case "Auto-Rule":
      return (
        <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M13 2 4.5 13.5H11L10 22l8.5-11.5H12L13 2Z" />
        </svg>
      );
    case "Web-Lookup":
      return (
        <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
          <circle cx="12" cy="12" r="9" />
          <path d="M3 12h18M12 3c3 3.5 3 14 0 18M12 3c-3 3.5-3 14 0 18" />
        </svg>
      );
    case "Learned-Manual":
      return <span className="text-[13px] leading-none">🧠</span>;
    case "Learned-Web":
      return <span className="text-[13px] leading-none">🌐</span>;
    case "Learned-Manual-Updated":
      return (
        <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 20h9" />
          <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5Z" />
        </svg>
      );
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
    case "VAT-Registry":
      return <span className="text-[13px] leading-none">🔢</span>;
    case "File-Name":
      return (
        <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8l-5-5Z" />
          <path d="M14 3v5h5M9 13h6M9 17h4" />
        </svg>
      );
    case "AI-Engine":
      return (
        <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 3.5 13.8 8.7 19 10.5l-5.2 1.8L12 17.5l-1.8-5.2L5 10.5l5.2-1.8L12 3.5Z" />
          <path d="M19 3.5v3M17.5 5h3M6 18v2.5M4.75 19.25h2.5" />
        </svg>
      );
  }
}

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
