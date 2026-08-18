import { useEffect, useMemo, useState } from "react";
import {
  CATEGORIES,
  CATEGORY_NAMES,
  mockWebSearch,
  type InvoiceRow,
} from "../lib/classifier";

export interface BulkApplyPayload {
  supplier: string;
  rowIds: string[];
  category: string;
  subCategory: string;
  confidence: number;
  source: "Web-Lookup" | "Manual-Override";
}

interface DraftItem {
  supplier: string;
  rowIds: string[];
  suggestedCat: string;
  suggestedSub: string;
  title: string;
  snippet: string;
  found: boolean;
  category: string;
  subCategory: string;
  include: boolean;
}

type ScanStatus = "pending" | "searching" | "done";

interface Props {
  targets: InvoiceRow[];
  onClose: () => void;
  onApply: (payload: BulkApplyPayload[]) => void;
}

function Spinner({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg className={`anim-spin ${className}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
      <path d="M12 3a9 9 0 1 0 9 9" />
    </svg>
  );
}

export default function BulkReviewModal({ targets, onClose, onApply }: Props) {
  const [items, setItems] = useState<DraftItem[]>(() => {
    const map = new Map<string, string[]>();
    targets.forEach((t) => {
      const arr = map.get(t.supplierName) ?? [];
      arr.push(t.id);
      map.set(t.supplierName, arr);
    });
    return Array.from(map.entries()).map(([supplier, rowIds]) => ({
      supplier,
      rowIds,
      suggestedCat: "",
      suggestedSub: "",
      title: "",
      snippet: "",
      found: false,
      category: "",
      subCategory: "",
      include: true,
    }));
  });
  const [statuses, setStatuses] = useState<Record<string, ScanStatus>>(() =>
    Object.fromEntries(
      Array.from(new Set(targets.map((t) => t.supplierName))).map((s) => [s, "pending" as ScanStatus]),
    ),
  );

  // סריקה רציפה של כל הספקים — כל תוצאה נוחתת בטבלה ברגע שהיא מגיעה
  useEffect(() => {
    let cancelled = false;
    const uniqueSuppliers = Array.from(new Set(targets.map((t) => t.supplierName)));
    (async () => {
      for (const supplier of uniqueSuppliers) {
        if (cancelled) return;
        setStatuses((s) => ({ ...s, [supplier]: "searching" }));
        const res = await mockWebSearch(supplier);
        if (cancelled) return;
        setItems((prev) =>
          prev.map((it) =>
            it.supplier === supplier
              ? {
                  ...it,
                  suggestedCat: res.suggestedCat,
                  suggestedSub: res.suggestedSub,
                  title: res.title,
                  snippet: res.snippet,
                  found: res.found,
                  category: res.suggestedCat,
                  subCategory: res.suggestedSub,
                }
              : it,
          ),
        );
        setStatuses((s) => ({ ...s, [supplier]: "done" }));
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const doneCount = items.filter((i) => statuses[i.supplier] === "done").length;
  const allDone = items.length > 0 && doneCount === items.length;
  const progress = items.length === 0 ? 0 : Math.round((doneCount / items.length) * 100);

  const included = useMemo(
    () => items.filter((i) => i.include && i.category),
    [items],
  );
  const includedInvoices = included.reduce((a, i) => a + i.rowIds.length, 0);
  const editedCount = included.filter(
    (i) => i.category !== i.suggestedCat || i.subCategory !== i.suggestedSub,
  ).length;

  const updateItem = (supplier: string, patch: Partial<DraftItem>) => {
    setItems((prev) => prev.map((it) => (it.supplier === supplier ? { ...it, ...patch } : it)));
  };

  const handleApply = () => {
    onApply(
      included.map((i) => {
        const edited = i.category !== i.suggestedCat || i.subCategory !== i.suggestedSub;
        return {
          supplier: i.supplier,
          rowIds: i.rowIds,
          category: i.category,
          subCategory: i.subCategory,
          confidence: edited ? 100 : 92,
          source: edited ? "Manual-Override" : "Web-Lookup",
        };
      }),
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6">
      <div className="anim-overlay absolute inset-0 bg-pine-950/60" onClick={onClose} aria-hidden />

      <div className="anim-modal relative flex max-h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-lg border border-line bg-card shadow-pop">
        {/* כותרת */}
        <header className="border-b border-line bg-pine-900 px-5 py-4 text-white">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="text-2xl">🔍</span>
              <div>
                <h2 className="font-display text-3xl leading-8">סיווג המוני באינטרנט</h2>
                <p className="text-xs text-pine-200">
                  תוצאות חיפוש עבור {items.length} ספקים · {targets.length} חשבוניות לא מסווגות
                </p>
              </div>
            </div>
            <div className="text-left">
              <div className="font-display text-4xl leading-9 text-gold-300 tabular-nums">{progress}%</div>
              <div className="text-[11px] text-pine-200">
                {allDone ? "הסריקה הושלמה" : `נסרקו ${doneCount} מתוך ${items.length}`}
              </div>
            </div>
          </div>
          <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-pine-800">
            <div
              className="h-full rounded-full bg-gold-400 transition-all duration-500 ease-out"
              style={{ width: `${progress}%` }}
            />
          </div>
        </header>

        {/* טבלת תוצאות */}
        <div className="thin-scroll flex-1 overflow-y-auto">
          <table className="w-full border-collapse text-sm">
            <thead className="sticky top-0 z-10 bg-pine-50 text-pine-800">
              <tr className="border-b border-line">
                {["", "ספק ותוצאת חיפוש", "קטגוריה מוצעת", "תת־קטגוריה", "כולל"].map((h, i) => (
                  <th key={i} className="px-3 py-2.5 text-right text-[11px] font-bold tracking-wide">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {items.map((it) => {
                const status = statuses[it.supplier] ?? "pending";
                const searching = status !== "done";
                const edited = it.category !== it.suggestedCat || it.subCategory !== it.suggestedSub;
                return (
                  <tr
                    key={it.supplier}
                    className={`border-b border-line/70 align-top transition-colors ${
                      it.include ? "bg-card" : "bg-line/20 opacity-60"
                    }`}
                  >
                    <td className="w-10 px-3 py-3">
                      {status === "done" ? (
                        <span className={`inline-flex rounded-full p-1 ${it.found ? "bg-pine-100 text-pine-600" : "bg-[#fbeedd] text-warn"}`}>
                          <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                            <path d="m4 12.5 5 5L20 6.5" />
                          </svg>
                        </span>
                      ) : (
                        <span className="inline-flex text-pine-500">
                          <Spinner />
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-3">
                      <div className="font-bold leading-5">
                        {it.supplier}
                        <span className="ms-2 font-display text-base text-pine-500">
                          {it.rowIds.length} חשבונית{it.rowIds.length > 1 ? "ות" : ""}
                        </span>
                      </div>
                      {searching ? (
                        <div className="scan-loading mt-1.5 h-9 rounded-md border border-line/60" />
                      ) : (
                        <div className="mt-1 max-w-md">
                          <div className={`text-xs font-bold ${it.found ? "text-pine-600" : "text-warn"}`}>{it.title}</div>
                          <div className="text-[11px] leading-4 text-ink-soft">{it.snippet}</div>
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-3">
                      {searching ? (
                        <div className="scan-loading h-8 w-36 rounded-md border border-line/60" />
                      ) : (
                        <>
                          <select
                            value={it.category}
                            onChange={(e) => {
                              const cat = e.target.value;
                              updateItem(it.supplier, { category: cat, subCategory: cat ? CATEGORIES[cat][0] : "" });
                            }}
                            className="ledger-select w-36 rounded-md border border-line bg-card py-1.5 pr-2 pl-6 text-xs font-bold outline-none transition focus:border-pine-400 focus:ring-2 focus:ring-pine-200"
                          >
                            <option value="">— ללא —</option>
                            {CATEGORY_NAMES.map((c) => (
                              <option key={c} value={c}>{c}</option>
                            ))}
                          </select>
                          {edited && (
                            <div className="mt-1 inline-flex items-center gap-1 rounded-full bg-[#f4e5dd] px-2 py-0.5 text-[10px] font-bold text-[#8a4a22]">
                              נערך ידנית → עקיפה ידנית 100%
                            </div>
                          )}
                        </>
                      )}
                    </td>
                    <td className="px-3 py-3">
                      {searching ? (
                        <div className="scan-loading h-8 w-36 rounded-md border border-line/60" />
                      ) : (
                        <select
                          value={it.subCategory}
                          disabled={!it.category}
                          onChange={(e) => updateItem(it.supplier, { subCategory: e.target.value })}
                          className="ledger-select w-36 rounded-md border border-line bg-card py-1.5 pr-2 pl-6 text-xs outline-none transition focus:border-pine-400 focus:ring-2 focus:ring-pine-200 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          {(CATEGORIES[it.category] ?? []).map((s) => (
                            <option key={s} value={s}>{s}</option>
                          ))}
                        </select>
                      )}
                    </td>
                    <td className="px-3 py-3">
                      <label className="flex cursor-pointer items-center justify-center">
                        <input
                          type="checkbox"
                          checked={it.include}
                          disabled={searching}
                          onChange={(e) => updateItem(it.supplier, { include: e.target.checked })}
                          className="h-4 w-4 accent-pine-600"
                        />
                      </label>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* תחתית */}
        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-line bg-pine-50/70 px-5 py-3.5">
          <div className="text-xs text-ink-soft">
            יוחלו <b className="font-display text-lg text-pine-700">{included.length}</b> ספקים על{" "}
            <b className="font-display text-lg text-pine-700">{includedInvoices}</b> חשבוניות
            {editedCount > 0 && (
              <span className="ms-2 rounded-full bg-[#f4e5dd] px-2 py-0.5 font-bold text-[#8a4a22]">
                {editedCount} נערכו ידנית
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={onClose}
              className="rounded-md border border-line bg-card px-4 py-2 text-sm font-bold text-ink-soft transition hover:border-pine-300 hover:text-pine-700"
            >
              ביטול
            </button>
            <button
              onClick={handleApply}
              disabled={!allDone || included.length === 0}
              className="inline-flex items-center gap-2 rounded-md bg-pine-600 px-5 py-2 text-sm font-bold text-white shadow-sm transition hover:bg-pine-500 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {!allDone && <Spinner className="w-4 h-4" />}
              {allDone ? "החל הכול ושמור במילון" : "סורק ספקים…"}
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
}
