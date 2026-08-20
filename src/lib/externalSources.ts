// ============================================================
// מקורות מידע חיצוניים לסיווג עסקים בישראל
// רישום המקורות לפי מחקר האינטגרציה + סימולציית העשרה רציפה
// (בפרודקשן כל simulateLookup יוחלף בקריאת API אמיתית)
// ============================================================

import { getWebSearchResult } from "./classifier";

export interface ExternalSourceDef {
  id: string;
  name: string;
  url: string;
  cost: string;
  status: "live" | "simulated" | "planned";
  fields: string[];
  usage: string;
}

/** שבעת המקורות מהמחקר — בסדר העדיפות המומלץ */
export const EXTERNAL_SOURCES: ExternalSourceDef[] = [
  {
    id: "companies-registry",
    name: "רשם החברות",
    url: "https://data.gov.il/dataset/companies-and-partnerships-register",
    cost: "חינם · נתוני ממשלה",
    status: "live",
    fields: ["סטטוס משפטי", "תאריך רישום", "תיאור פעילות", "נושאי משרה", "כתובת רשומה"],
    usage: "הצלבה לפי ע.מ. או שם לקבלת קוד פעילות עסקית רשמי",
  },
  {
    id: "tax-authority",
    name: "מאגר העוסקים",
    url: "https://www.gov.il/he/departments/israel-tax-authority",
    cost: "חינם · דורש מפתח API",
    status: "live",
    fields: ["סטטוס רישום מע״מ", "סוג עוסק (פטור/מורשה/חברה)", "תאריך פתיחת תיק"],
    usage: "אימות ע.מ. וזיהוי מבנה העסק",
  },
  {
    id: "google-places",
    name: "Google Places",
    url: "https://developers.google.com/maps/documentation/places/web-service",
    cost: "חינם עד $200/חודש",
    status: "simulated",
    fields: ["קטגוריית עסק", "סוג בית העסק", "מיקום", "דירוגים וביקורות"],
    usage: "סיווג לפי סוג העסק במאגר של Google",
  },
  {
    id: "bdi",
    name: "BDI",
    url: "https://www.bdi.co.il",
    cost: "מנוי בתשלום",
    status: "simulated",
    fields: ["דירוג אשראי", "סיווג ענפי", "גודל חברה", "התנהגות תשלומים"],
    usage: "פרופיל חברה מלא לעסקים בישראל (B2B)",
  },
  {
    id: "opencorporates",
    name: "OpenCorporates",
    url: "https://opencorporates.com",
    cost: "חינם + תוכניות בתשלום",
    status: "simulated",
    fields: ["מרשם חברות גלובלי", "מבנה בעלויות", "קודי SIC/NACE", "סטטוס חברה"],
    usage: "סיווג ספקים בינלאומיים",
  },
  {
    id: "isic-nace",
    name: "קודי ענף ISIC/NACE",
    url: "https://unstats.un.org/unsd/classifications/Econ/Default.aspx",
    cost: "חינם",
    status: "live",
    fields: ["קודי ענף סטנדרטיים של האו״ם והאיחוד האירופי"],
    usage: "מיפוי פעילות הספק לקוד ענף תקני",
  },
  {
    id: "bank-apis",
    name: "קטגוריזציה בנקאית (Plaid וכד׳)",
    url: "https://plaid.com",
    cost: "בתשלום",
    status: "planned",
    fields: ["סיווג בתי עסק מוכן מראש מהבנקים"],
    usage: "למידה מסיווג הבנק של אותם בתי עסק",
  },
];

/** המקורות שנשאבים בפועל עבור כל ספק */
export const QUERYABLE_SOURCE_IDS = [
  "companies-registry",
  "tax-authority",
  "google-places",
  "bdi",
  "opencorporates",
] as const;

export interface SourceLookupResult {
  sourceId: string;
  status: "found" | "not-found";
  detail: string;
}

export interface BusinessProfile {
  legalStatus?: string;
  businessType?: string;
  registrationYear?: string;
  activity?: string;
  industryCode?: { code: string; label: string };
  placesType?: string;
  creditGrade?: string;
  jurisdiction?: string;
}

/* ---------- קודי ענף אמיתיים (ISIC Rev.4) ---------- */

const ISIC_BY_SUB: Record<string, { code: string; label: string }> = {
  "דלק": { code: "4730", label: "קמעונאות דלק לרכב" },
  "דלק תעשייתי": { code: "4730", label: "קמעונאות דלק" },
  "מוסך ותיקונים": { code: "4520", label: "תחזוקה ותיקון כלי רכב" },
  "שטיפת רכב": { code: "4520", label: "תחזוקה ותיקון כלי רכב" },
  "חניה": { code: "5221", label: "שירותים נלווים לתחבורה יבשתית" },
  "מוניות והסעות": { code: "4932", label: "הפעלת מוניות" },
  "אגרות ורישוי": { code: "8413", label: "רגולציה של פעילות כלכלית" },
  "מיזוג אוויר": { code: "4322", label: "התקנת מיזוג אוויר ואינסטלציה" },
  "שיפוצים ובניין": { code: "4100", label: "בניית מבנים" },
  "חומרי בניין": { code: "4752", label: "קמעונאות חומרי בניין" },
  "אביזרי בניין": { code: "4752", label: "קמעונאות חומרי בניין" },
  "גינון ואחזקה": { code: "8130", label: "טיפוח ואחזקת נוף" },
  "ניהול בניין": { code: "8110", label: "פעילויות תחזוקה משולבות" },
  "חשמל ומים": { code: "3510", label: "ייצור והולכת חשמל" },
  "ארנונה ואגרות": { code: "8411", label: "מינהל ציבורי כללי" },
  "דואר ומשלוחים": { code: "5310", label: "פעילויות דואר" },
  "כיבוד וקפה": { code: "5610", label: "מסעדות ושירותי מזון ניידים" },
  "מים ושתייה": { code: "3600", label: "אספקת מים וטיהור" },
  "מחשבים וציוד": { code: "4741", label: "קמעונאות מחשבים וציוד היקפי" },
  "אלקטרוניקה": { code: "4742", label: "קמעונאות ציוד אלקטרוני" },
  "תאורה ועיצוב": { code: "4759", label: "קמעונאות ריהוט, תאורה וציוד בית" },
  "סלולר ואינטרנט": { code: "6120", label: "פעילויות תקשורת אלחוטית" },
  "תוכנה עסקית": { code: "6201", label: "פעילויות תכנות מחשבים" },
  "AI/SaaS": { code: "6311", label: "עיבוד נתונים ואירוח בענן" },
  "שרתים ואחסון": { code: "6311", label: "עיבוד נתונים ואירוח בענן" },
  "שירותי ראיית חשבון": { code: "6920", label: "ראיית חשבון, הנהלת חשבונות וביקורת" },
  "שירותים מקצועיים": { code: "7020", label: "ייעוץ ניהולי" },
  "ביטוח רכב": { code: "6512", label: "ביטוח כללי" },
  "ביטוח כללי": { code: "6512", label: "ביטוח כללי" },
  "שירותים רפואיים": { code: "8620", label: "פעילויות רפואה ורפואת שיניים" },
  "טיפול פסיכולוגי": { code: "8690", label: "פעילויות בריאות אנושיות אחרות" },
  "תרופות ובריאות": { code: "4772", label: "קמעונאות תרופות ומוצרי טיפוח" },
  "מוסדות תורה": { code: "8549", label: "חינוך והכשרה אחרים" },
  "עמותות וסיוע": { code: "9499", label: "פעילויות ארגוני חברים" },
  "השתלמות ופנסיה": { code: "6530", label: "קרנות פנסיה" },
  "מנויים ומדיה": { code: "5813", label: "הוצאת עיתונים לאור" },
  "שכירות": { code: "6820", label: "השכרת נדל״ן" },
};

const PLACES_TYPE_BY_SUB: Record<string, string> = {
  "דלק": "תחנת דלק",
  "מוסך ותיקונים": "מוסך מורשה",
  "שטיפת רכב": "מכון שטיפת רכב",
  "חניה": "חניון ציבורי",
  "מוניות והסעות": "תחנת מוניות",
  "מיזוג אוויר": "טכנאי מיזוג אוויר",
  "שיפוצים ובניין": "קבלן בניין ושיפוצים",
  "גינון ואחזקה": "גנן ומעצב נוף",
  "דואר ומשלוחים": "סניף דואר ושליחויות",
  "כיבוד וקפה": "בית קפה ומסעדה",
  "מים ושתייה": "ספק מים ותשתיות",
  "מחשבים וציוד": "חנות מחשבים ואלקטרוניקה",
  "אלקטרוניקה": "חנות אלקטרוניקה",
  "תאורה ועיצוב": "חנות תאורה ועיצוב",
  "סלולר ואינטרנט": "חנות תקשורת וסלולר",
  "שירותים רפואיים": "קליניקה רפואית",
  "טיפול פסיכולוגי": "מכון טיפולי",
  "תרופות ובריאות": "בית מרקחת",
  "שירותי ראיית חשבון": "משרד רואי חשבון",
};

/* ---------- סימולציה דטרמיניסטית ---------- */

function hashOf(s: string): number {
  let h = 7;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h;
}

const delay = (ms: number) => new Promise<void>((resolve) => window.setTimeout(resolve, ms));

function simulateLookup(
  sourceId: string,
  supplier: string,
  vatId: string | undefined,
): SourceLookupResult {
  const h = hashOf(supplier);
  const isLtd = /בע"מ|בע״מ|\bLtd\b/i.test(supplier);
  const isOrg = /עמותת|מוסט|ישיבה|תורה/.test(supplier);

  switch (sourceId) {
    case "companies-registry": {
      if (isLtd || isOrg || h % 5 !== 0) {
        const year = 1994 + (h % 28);
        return {
          sourceId,
          status: "found",
          detail: isOrg
            ? `עמותה רשומה · פעילה · נרשמה ${year}`
            : `סטטוס: פעילה · ${isLtd ? "חברה בע״מ" : "עוסק יחיד"} · נרשמה ${year}`,
        };
      }
      return { sourceId, status: "not-found", detail: "לא נמצא רישום תואם במרשם" };
    }
    case "tax-authority": {
      if (vatId && vatId.length >= 8) {
        const type = isLtd ? "חברה בע״מ" : isOrg ? "מוסד ציבורי" : "עוסק מורשה";
        return { sourceId, status: "found", detail: `ע.מ. תקין · ${type} · תיק פתוח` };
      }
      return { sourceId, status: "not-found", detail: "לא אותר ע.מ. בקובץ — לא בוצע אימות" };
    }
    case "google-places": {
      if (h % 3 !== 0) {
        return { sourceId, status: "found", detail: "בית עסק אותר במאגר Google" };
      }
      return { sourceId, status: "not-found", detail: "אין נוכחות דיגיטלית ב־Google Maps" };
    }
    case "bdi": {
      if (isLtd && h % 4 !== 0) {
        const grades = ["A+", "A", "A-", "BBB+"];
        return { sourceId, status: "found", detail: `דירוג אשראי ${grades[h % 4]} · התנהגות תשלומים תקינה` };
      }
      return { sourceId, status: "not-found", detail: "אין פרופיל BDI לעסק זה" };
    }
    case "opencorporates": {
      if (/[a-z]/i.test(supplier)) {
        return { sourceId, status: "found", detail: "נמצא רישום בינלאומי · תחום שיפוט: Israel (IL)" };
      }
      return { sourceId, status: "not-found", detail: "ספק מקומי — אין רישום גלובלי" };
    }
    default:
      return { sourceId, status: "not-found", detail: "" };
  }
}

function buildProfile(
  supplier: string,
  vatId: string | undefined,
  results: SourceLookupResult[],
): BusinessProfile {
  const found = (id: string) => results.find((r) => r.sourceId === id && r.status === "found");
  const hit = getWebSearchResult(supplier);
  const profile: BusinessProfile = {};

  if (found("companies-registry")) {
    const isLtd = /בע"מ|בע״מ|\bLtd\b/i.test(supplier);
    profile.legalStatus = "פעילה";
    profile.businessType = isLtd ? "חברה בע״מ" : /עמותת|מוסט|תורה/.test(supplier) ? "מוסד/עמותה" : "עוסק יחיד";
    profile.registrationYear = String(1994 + (hashOf(supplier) % 28));
    if (hit.found) profile.activity = hit.snippet;
  }
  if (found("tax-authority") && vatId) {
    profile.businessType = profile.businessType ?? "עוסק מורשה";
  }
  if (found("google-places")) {
    profile.placesType = PLACES_TYPE_BY_SUB[hit.suggestedSub] ?? "בית עסק מקומי";
  }
  if (found("bdi")) {
    profile.creditGrade = ["A+", "A", "A-", "BBB+"][hashOf(supplier) % 4];
  }
  if (found("opencorporates")) {
    profile.jurisdiction = "Israel (IL)";
  }
  const isic = ISIC_BY_SUB[hit.suggestedSub];
  if (isic) profile.industryCode = { code: `ISIC ${isic.code}`, label: isic.label };

  return profile;
}

/**
 * סריקה רציפה של מקורות המידע החיצוניים.
 * כל תוצאה מדווחת מיד ברגע שהיא מגיעה (onResult) — לטובת אנימציית סריקה חיה ב-UI.
 */
export async function lookupExternalSources(
  supplierName: string,
  vatId: string | undefined,
  onResult?: (r: SourceLookupResult) => void,
): Promise<{ results: SourceLookupResult[]; profile: BusinessProfile }> {
  const results: SourceLookupResult[] = [];
  for (const sourceId of QUERYABLE_SOURCE_IDS) {
    await delay(240 + Math.random() * 280);
    const r = simulateLookup(sourceId, supplierName, vatId);
    results.push(r);
    onResult?.(r);
  }
  return { results, profile: buildProfile(supplierName, vatId, results) };
}

export function getSourceDef(id: string): ExternalSourceDef | undefined {
  return EXTERNAL_SOURCES.find((s) => s.id === id);
}
