import { useRef, useState, type DragEvent } from "react";

interface Props {
  onFile: (file: File) => void;
  parsing: boolean;
}

export default function UploadZone({ onFile, parsing }: Props) {
  const [dragOver, setDragOver] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file && !parsing) onFile(file);
  };

  return (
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
      className={`anim-rise group relative cursor-pointer overflow-hidden rounded-lg border-2 border-dashed px-5 py-4 transition-all duration-200 ${
        dragOver
          ? "border-gold-500 bg-gold-100/70 shadow-lg"
          : "border-pine-300/80 bg-card hover:border-pine-400 hover:bg-pine-50/70 hover:shadow-md"
      } ${parsing ? "pointer-events-none" : ""}`}
      style={{ animationDelay: "0.05s" }}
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
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-2 transition-colors ${
              dragOver ? "border-gold-500 bg-gold-400 text-pine-950" : "border-pine-300 bg-pine-50 text-pine-600"
            }`}
          >
            {parsing ? (
              <svg className="anim-spin w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
                <path d="M12 3a9 9 0 1 0 9 9" />
              </svg>
            ) : (
              <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 15V4m0 0 4 4m-4-4L8 8" />
                <path d="M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3" />
              </svg>
            )}
          </span>
          <div>
            <div className="font-display text-2xl leading-7 text-pine-800">
              {parsing ? "מנתח את הקובץ…" : dragOver ? "שחררו את הקובץ כאן" : "טעינת חשבוניות מ־CSV / XLSX"}
            </div>
            <div className="text-[11px] text-ink-soft">
              {parsing
                ? "זיהוי עמודות · נרמול תאריכים · הצלבה מול מילון הלמידה ומרשם ע.מ."
                : "גררו קובץ או לחצו לעיון · סיווגים קיימים בקובץ נשמרים · ספקים מוכרים מסווגים אוטומטית"}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {["CSV", "XLSX", "XLS"].map((f) => (
            <span key={f} className="rounded border border-line bg-card px-2 py-0.5 font-display text-sm text-pine-600">
              {f}
            </span>
          ))}
          <span className="rounded-md bg-gold-400 px-4 py-1.5 text-xs font-extrabold text-pine-950 shadow-sm transition-all duration-200 group-hover:-translate-y-0.5 group-hover:shadow-md">
            📤 עיון בקבצים
          </span>
        </div>
      </div>
    </div>
  );
}
