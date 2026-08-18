import { useEffect, useMemo, useState } from "react";
import { SOURCE_META, formatDate, type LearnedMapping } from "../lib/classifier";

interface Props {
  open: boolean;
  mappings: Record<string, LearnedMapping>;
  onClose: () => void;
  onDelete: (supplier: string) => void;
}

function IconTrash({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 6h18M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
      <path d="M10 11v6M14 11v6" />
    </svg>
  );
}

function IconClose({ className = "w-5 h-5" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      <path d="M6 6l12 12M18 6 6 18" />
    </svg>
  );
}

export default function LearnedDrawer({ open, mappings, onClose, onDelete }: Props) {
  const [query, setQuery] = useState("");

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const entries = useMemo(() => {
    const all = Object.entries(mappings).sort(
      (a, b) => new Date(b[1].updatedAt).getTime() - new Date(a[1].updatedAt).getTime(),
    );
    const q = query.trim().toLowerCase();
    if (!q) return all;
    return all.filter(
      ([supplier, m]) =>
        supplier.toLowerCase().includes(q) ||
        m.category.includes(q) ||
        m.subCategory.includes(q),
    );
  }, [mappings, query]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50">
      {/* שכבת רקע */}
      <div className="anim-overlay absolute inset-0 bg-pine-950/55" onClick={onClose} aria-hidden />

      {/* המגירה — נכנסת מימין */}
      <aside className="anim-drawer absolute right-0 top-0 flex h-full w-full flex-col border-l border-line bg-card shadow-pop sm:max-w-[400px]">
        <header className="bg-pine-900 px-5 py-4 text-white">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <span className="text-2xl">🧠</span>
              <div>
                <h2 className="font-display text-3xl leading-8">מילון למידה</h2>
                <p className="text-xs text-pine-200">ספקים שנלמדו ונשמרו מקומית</p>
              </div>
            </div>
            <button
              onClick={onClose}
              aria-label="סגירה"
              className="rounded-md border border-pine-700 bg-pine-800 p-1.5 text-pine-100 transition hover:bg-pine-700 hover:text-white"
            >
              <IconClose />
            </button>
          </div>
          <div className="mt-3 flex items-center gap-2">
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="חיפוש במילון…"
              className="w-full rounded-md border border-pine-700 bg-pine-800/80 px-3 py-2 text-sm text-white placeholder:text-pine-300 outline-none transition focus:border-pine-400 focus:ring-2 focus:ring-pine-500/40"
            />
            <span className="shrink-0 rounded-full border border-gold-400/50 bg-pine-800 px-2.5 py-1 font-display text-lg leading-5 text-gold-300">
              {entries.length}
            </span>
          </div>
        </header>

        <div className="thin-scroll flex-1 overflow-y-auto">
          {entries.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center gap-3 px-8 text-center">
              <svg className="w-16 h-16 text-pine-200" viewBox="0 0 64 64" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M32 12c-8 0-13 6-13 13 0 3 1 5 2 7-3 2-4 5-4 8 0 7 6 12 15 12s15-5 15-12c0-3-1-6-4-8 1-2 2-4 2-7 0-7-5-13-13-13Z" />
                <path d="M32 12v40M32 22c-4 0-7 3-7 6M32 30c4 0 7 3 7 6M32 40c-4 0-7 2-7 5" />
              </svg>
              {Object.keys(mappings).length === 0 ? (
                <>
                  <p className="font-display text-2xl text-pine-700">המילון ריק</p>
                  <p className="text-sm leading-6 text-ink-soft">
                    שנו קטגוריה של ספק בטבלה, או הריצו סיווג המוני —
                    והמיפויים יישמרו כאן ויוחלו אוטומטית בפעם הבאה.
                  </p>
                </>
              ) : (
                <>
                  <p className="font-display text-2xl text-pine-700">אין תוצאות לחיפוש</p>
                  <p className="text-sm text-ink-soft">נסו מילה אחרת</p>
                </>
              )}
            </div>
          ) : (
            <ul className="divide-y divide-line/70">
              {entries.map(([supplier, m]) => (
                <li key={supplier} className="group px-5 py-3.5 transition-colors hover:bg-pine-50/70">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="truncate font-bold text-[15px]">{supplier}</div>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs">
                        <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-bold ${SOURCE_META[m.source].chip}`}>
                          <span className={`h-1.5 w-1.5 rounded-full ${SOURCE_META[m.source].dot}`} />
                          {SOURCE_META[m.source].label}
                        </span>
                        <span className="text-ink-soft">
                          נלמד ב־{formatDate(m.updatedAt.slice(0, 10))}
                        </span>
                      </div>
                      <div className="mt-1.5 flex items-center gap-1.5 text-sm">
                        <span className="rounded bg-pine-100 px-2 py-0.5 font-bold text-pine-800">{m.category}</span>
                        <svg className="w-3.5 h-3.5 text-ink-soft" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M19 12H5m6-6-6 6 6 6" />
                        </svg>
                        <span className="rounded bg-gold-100 px-2 py-0.5 font-bold text-gold-700">{m.subCategory}</span>
                      </div>
                    </div>
                    <button
                      onClick={() => onDelete(supplier)}
                      aria-label={`מחיקת המיפוי של ${supplier}`}
                      title="מחיקה תחזיר את החשבוניות לסיווג המקורי"
                      className="shrink-0 rounded-md border border-line bg-card p-2 text-ink-soft opacity-70 transition hover:border-bad/50 hover:bg-[#f9e4e2] hover:text-bad group-hover:opacity-100"
                    >
                      <IconTrash />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        <footer className="border-t border-line bg-pine-50/70 px-5 py-3 text-[11px] leading-5 text-ink-soft">
          <b className="text-pine-700">{Object.keys(mappings).length}</b> מיפויים פעילים · נשמר ב־localStorage ·
          מחיקת מיפוי מחזירה את שורות הספק לסיווג החוקים האוטומטי.
        </footer>
      </aside>
    </div>
  );
}
