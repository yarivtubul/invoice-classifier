import { useRef, useState, type DragEvent } from "react";

interface Props {
  onFile: (file: File) => void;
  parsing: boolean;
}

function IconUploadTray({ className = "w-6 h-6" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 15V4m0 0 4 4m-4-4L8 8" />
      <path d="M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3" />
    </svg>
  );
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
      className={`anim-rise mt-4 flex cursor-pointer items-center gap-4 rounded-lg border-2 border-dashed px-4 py-3.5 transition-all duration-200 sm:px-5 ${
        dragOver
          ? "scale-[1.005] border-gold-500 bg-gold-100/70 shadow-card"
          : "border-pine-300/70 bg-card/70 hover:border-pine-400 hover:bg-pine-50/70"
      } ${parsing ? "pointer-events-none opacity-80" : ""}`}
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

      <span
        className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full border transition-colors ${
          dragOver
            ? "border-gold-500 bg-gold-400 text-pine-950"
            : "border-pine-200 bg-pine-100 text-pine-700"
        }`}
      >
        {parsing ? (
          <svg className="anim-spin w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
            <path d="M12 3a9 9 0 1 0 9 9" />
          </svg>
        ) : (
          <IconUploadTray className="w-5 h-5" />
        )}
      </span>

      <div className="min-w-0 flex-1">
        <div className="text-sm font-extrabold text-pine-800">
          {parsing ? "מנתח את הקובץ…" : dragOver ? "שחררו את הקובץ כאן" : "טעינת חשבוניות מ־CSV / XLSX"}
        </div>
        <div className="truncate text-[11px] text-ink-soft">
          {parsing
            ? "מזהה עמודות, מנרמל תאריכים וסכומים, ומצליב מול מילון הלמידה"
            : "גררו קובץ חדש להחלפת הנתונים · ספקים מוכרים מהמילון יסווגו אוטומטית"}
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-1.5">
        {["CSV", "XLSX", "XLS"].map((f) => (
          <span
            key={f}
            className={`rounded border px-1.5 py-0.5 font-display text-sm leading-5 ${
              dragOver
                ? "border-gold-600/50 bg-card text-gold-700"
                : "border-line bg-pine-50 text-pine-600"
            }`}
          >
            {f}
          </span>
        ))}
      </div>
    </div>
  );
}
