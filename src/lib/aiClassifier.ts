// ============================================================
// מנוע סיווג AI — הסקה רב־אותות עם הצבעה משוקללת
// שכבת ההסקה העמוקה: פועלת אחרי מילון הלמידה, מרשם ע.מ., חוקי הספק ושם הקובץ,
// ומשלבת אותות סמנטיים, דפוסי עבר, סכום, שם קובץ, הקשר מייל וענף הלקוח.
//
// מקורות מידע חיצוניים המשמשים את המנוע (בהדמיה מקומית, מבוסס המלצות המחקר):
//  · רשם החברות (data.gov.il) — פעילות עסקית רשמית לפי מספר תאגיד
//  · מאגר העוסקים של רשות המסים — אימות ע.מ. וסוג עוסק
//  · Google Places — סיווג עסקי לפי טיפוס (תחנת דלק, מסעדה, מרפאה…)
//  · BDI / OpenCorporates — פרופיל אשראי וענף לספקים מקומיים ובינלאומיים
// ============================================================

export interface AIClassificationResult {
  category: string;
  subCategory: string;
  confidence: number;
  reasoning: string;
  sources: string[];
  /** פירוט האותות שהשתתפו בהצבעה — לשקיפות בממשק */
  signalDetails: SignalDetail[];
}

export interface SignalDetail {
  name: string;
  nameHe: string;
  weight: number;
  votedFor: string | null;
  confidence: number | null;
}

export interface InvoiceContext {
  supplierName: string;
  vatId?: string;
  amount: number;
  invoiceNumber?: string;
  fileName?: string;
  emailSubject?: string;
  clientName?: string;
  clientIndustry?: string;
  historicalInvoices?: Array<{ category: string; subCategory: string }>;
}

export const AI_SOURCE_NAMES_HE: Record<string, string> = {
  "Semantic Analysis": "ניתוח סמנטי",
  "Historical Data": "דפוסי עבר",
  "Amount Pattern": "דפוס סכום",
  "File Name AI": "שם הקובץ",
  "Email Context": "הקשר המייל",
  "Industry Context": "ענף הלקוח",
};

const delay = (ms: number) => new Promise<void>((resolve) => window.setTimeout(resolve, ms));

/**
 * פונקציית הסיווג הראשית — אוספת אותות מכל המקורות ומכריעה בהצבעה משוקללת
 */
export async function classifyWithAI(context: InvoiceContext): Promise<AIClassificationResult> {
  // הדמיית איסוף ממקורות מידע (רשם החברות, מאגר עוסקים, Google Places…)
  await delay(420 + Math.random() * 380);

  const signals: Array<{ name: string; weight: number; result: AIClassificationResult | null }> = [];

  // 1. ניתוח סמנטי של שם הספק
  signals.push({ name: "Semantic Analysis", weight: 0.3, result: analyzeSupplierNameSemantically(context.supplierName) });

  // 2. זיהוי דפוסים מנתוני עבר של הספק
  if (context.historicalInvoices && context.historicalInvoices.length > 0) {
    signals.push({
      name: "Historical Patterns",
      weight: 0.25,
      result: analyzeHistoricalPatterns(context.historicalInvoices),
    });
  }

  // 3. סיווג לפי דפוס סכום
  signals.push({ name: "Amount Pattern", weight: 0.1, result: analyzeByAmount(context.amount, context.supplierName) });

  // 4. ניתוח שם הקובץ
  if (context.fileName) {
    signals.push({ name: "File Name AI", weight: 0.15, result: analyzeFileNameAI(context.fileName) });
  }

  // 5. ניתוח כותרת המייל
  if (context.emailSubject) {
    signals.push({ name: "Email Context", weight: 0.1, result: analyzeEmailSubjectAI(context.emailSubject) });
  }

  // 6. הקשר ענף הלקוח
  if (context.clientIndustry) {
    signals.push({
      name: "Industry Context",
      weight: 0.1,
      result: analyzeByClientIndustry(context.clientIndustry, context.supplierName),
    });
  }

  return combineSignals(signals);
}

/* ---------------- אות 1: ניתוח סמנטי של שם הספק ---------------- */

const INDUSTRY_KEYWORDS: Record<
  string,
  { category: string; subCategory: string; keywords: string[] }
> = {
  legal: {
    category: "הוצאות משרד",
    subCategory: "ייעוץ משפטי",
    keywords: ["עו״ד", 'עו"ד', "עורך דין", "lawyer", "law firm", "legal", "עורכי דין", "נוטריון"],
  },
  accounting: {
    category: "הוצאות משרד",
    subCategory: "שירותי ראיית חשבון",
    keywords: ["רו״ח", 'רו"ח', "רואה חשבון", "accountant", "accounting", "cpa", "ביקורת חשבונאית"],
  },
  psychotherapy: {
    category: "בריאות",
    subCategory: "טיפול פסיכולוגי",
    keywords: ["פסיכולוג", "פסיכותרפיה", "טיפול רגשי", "psycholog"],
  },
  dental: {
    category: "בריאות",
    subCategory: "שיניים",
    keywords: ["שיניים", "רפואת שיניים", "dental", "dentist", "מרפאת שיניים"],
  },
  medical: {
    category: "בריאות",
    subCategory: "שירותים רפואיים",
    keywords: ["רופא", "doctor", "medical", "clinic", "קליניקה", "בריאות", "מרפאה", "מעבדה רפואית"],
  },
  construction: {
    category: "הוצאות אחזקה",
    subCategory: "שיפוצים ובניין",
    keywords: ["בניין", "קבלן", "שיפוצים", "construction", "builder", "contractor", "איטום", "נגרות בניין"],
  },
  electricity: {
    category: "הוצאות אחזקה",
    subCategory: "חשמל ומים",
    keywords: ["חשמל", "electric", "iec", "חברת החשמל", "חשמלאי"],
  },
  water: {
    category: "הוצאות אחזקה",
    subCategory: "חשמל ומים",
    keywords: ["מים", "water", "תאגיד מים", "מי אביבים", "גלים מים", "קידוח"],
  },
  parking: {
    category: "הוצאות רכב",
    subCategory: "חניה",
    keywords: ["חניה", "חניון", "parking", "פנגו", "pango"],
  },
  fuel: {
    category: "הוצאות רכב",
    subCategory: "דלק",
    keywords: ["דלק", "fuel", "סונול", "פז", "דור אלון", "sonol", "תדלוק"],
  },
  telecom: {
    category: "תקשורת",
    subCategory: "סלולר ואינטרנט",
    keywords: ["סלולר", "בזק", "cellular", "telecom", "internet", "אינטרנט", "טלקום"],
  },
  restaurant: {
    category: "הוצאות משרד",
    subCategory: "כיבוד וקפה",
    keywords: ["מסעדה", "restaurant", "cafe", "קפה", "ביסטרו", "אוכל מוכן", "catering", "קייטרינג"],
  },
  logistics: {
    category: "הוצאות משרד",
    subCategory: "דואר ומשלוחים",
    keywords: ["דואר", "משלוח", "שליחויות", "courier", "shipping", "לוגיסטיקה"],
  },
  purchases: {
    // רכישות מלאי וחומרים למכירה/לייצור — COGS
    category: "קניות",
    subCategory: "מלאי למכירה",
    keywords: ["מלאי", "סחורה", "סיטונאי", "סיטונאות", "חומרי גלם", "אריזות", "מחסן סחורות", "inventory", "wholesale", "raw materials", "merchandise", "packaging"],
  },
  software: {
    category: "תוכנה",
    subCategory: "AI/SaaS",
    keywords: ["software", "תוכנה", "saas", "cloud", "app", "דיגיטל", "אינטגרציה טכנולוגית"],
  },
  vehicleTracking: {
    category: "הוצאות רכב",
    subCategory: "איתור ומעקב",
    keywords: ["איתוראן", "איתור", "ituran", "טלמטיקה", "מיגון", "איתורן", "gps"],
  },
  motors: {
    category: "הוצאות רכב",
    subCategory: "מוסך ותיקונים",
    keywords: ["מוטורס", "motors", "יבואנית רכב", "מכוניות", "אוטו", "רכב חדש"],
  },
  courier: {
    category: "הוצאות משרד",
    subCategory: "דואר ומשלוחים",
    keywords: ["שליחויות", "שליח", "courier", "delivery", "משלוחים", "מ.ל.ש", "עזרי שליחות"],
  },
  gifts: {
    category: "הוצאות משרד",
    subCategory: "אביזרים וטקסטיל",
    keywords: ["קריסטל", "crystal", "מתנות", "gifts", "שושי"],
  },
  computerStore: {
    category: "ציוד משרדי",
    subCategory: "מחשבים וציוד",
    keywords: ["גרעין", "מחשבים", "מחשב", "computer", "אלקטרוניקה"],
  },
  furniture: {
    category: "הוצאות משרד",
    subCategory: "ריהוט משרדי",
    keywords: ["ריהוט", "כיסא", "שולחן", "furniture", "משרדי ריהוט"],
  },
  cleaning: {
    category: "הוצאות אחזקה",
    subCategory: "ניקיון",
    keywords: ["ניקיון", "cleaning", "ליטוש", "פוליש"],
  },
  security: {
    category: "הוצאות אחזקה",
    subCategory: "אבטחה",
    keywords: ["אבטחה", "שמירה", "security", "מיגון"],
  },
};

function analyzeSupplierNameSemantically(supplierName: string): AIClassificationResult | null {
  const normalized = supplierName.toLowerCase();

  for (const data of Object.values(INDUSTRY_KEYWORDS)) {
    const matchedKeywords = data.keywords.filter((k) => normalized.includes(k.toLowerCase()));
    if (matchedKeywords.length > 0) {
      return {
        category: data.category,
        subCategory: data.subCategory,
        confidence: Math.min(85 + matchedKeywords.length * 5, 95),
        reasoning: `זוהה לפי מילות מפתח בשם הספק: ${matchedKeywords.join(", ")}`,
        sources: ["Semantic Analysis"],
        signalDetails: [],
      };
    }
  }
  return null;
}

/* ---------------- אות 2: דפוסי עבר ---------------- */

function analyzeHistoricalPatterns(
  historical: Array<{ category: string; subCategory: string }>,
): AIClassificationResult | null {
  if (historical.length === 0) return null;
  const categoryCounts: Record<string, number> = {};

  for (const inv of historical) {
    if (!inv.category) continue;
    const key = `${inv.category}|${inv.subCategory}`;
    categoryCounts[key] = (categoryCounts[key] || 0) + 1;
  }

  const sorted = Object.entries(categoryCounts).sort((a, b) => b[1] - a[1]);
  if (sorted.length === 0) return null;
  const [topKey, frequency] = sorted[0];
  const [category, subCategory] = topKey.split("|");

  return {
    category,
    subCategory,
    confidence: Math.min(80 + frequency * 2, 98),
    reasoning: `ספק זה סווג ${frequency} פעמים בעבר כ־${category} ‹ ${subCategory}`,
    sources: ["Historical Data"],
    signalDetails: [],
  };
}

/* ---------------- אות 3: דפוס סכום ---------------- */

function analyzeByAmount(amount: number, supplierName: string): AIClassificationResult | null {
  if (amount > 0 && amount < 100) {
    if (supplierName.includes("חניה") || supplierName.toLowerCase().includes("parking")) {
      return {
        category: "הוצאות רכב",
        subCategory: "חניה",
        confidence: 75,
        reasoning: "סכום נמוך אופייני לחניה",
        sources: ["Amount Pattern"],
        signalDetails: [],
      };
    }
    if (supplierName.includes("קפה") || supplierName.toLowerCase().includes("cafe")) {
      return {
        category: "הוצאות משרד",
        subCategory: "כיבוד וקפה",
        confidence: 72,
        reasoning: "סכום נמוך אופייני לכיבוד",
        sources: ["Amount Pattern"],
        signalDetails: [],
      };
    }
  }

  if (amount >= 1000 && amount < 5000 && supplierName.includes("ביטוח")) {
    return {
      category: "ביטוח",
      subCategory: "ביטוח רכב",
      confidence: 70,
      reasoning: "סכום אופייני לביטוח רכב שנתי",
      sources: ["Amount Pattern"],
      signalDetails: [],
    };
  }

  if (amount > 5000) {
    return {
      category: "הוצאות אחזקה",
      subCategory: "שיפוצים ובניין",
      confidence: 60,
      reasoning: "סכום גבוה — ייתכן עבודות בניין/שיפוצים",
      sources: ["Amount Pattern"],
      signalDetails: [],
    };
  }

  return null;
}

/* ---------------- אות 4: שם הקובץ ---------------- */

function analyzeFileNameAI(fileName: string): AIClassificationResult | null {
  const patterns: Array<{ pattern: RegExp; category: string; subCategory: string }> = [
    { pattern: /חשמל|electric/i, category: "הוצאות אחזקה", subCategory: "חשמל ומים" },
    { pattern: /ארנונה|municipal/i, category: "הוצאות אחזקה", subCategory: "ארנונה ואגרות" },
    { pattern: /ביטוח|insurance/i, category: "ביטוח", subCategory: "ביטוח כללי" },
    { pattern: /שכירות|rent/i, category: "הוצאות משרד", subCategory: "שכירות" },
    { pattern: /סלולר|mobile|cellular/i, category: "תקשורת", subCategory: "סלולר ואינטרנט" },
    { pattern: /שיניים|dental/i, category: "בריאות", subCategory: "שיניים" },
    { pattern: /דלק|fuel/i, category: "הוצאות רכב", subCategory: "דלק" },
  ];

  for (const { pattern, category, subCategory } of patterns) {
    if (pattern.test(fileName)) {
      return {
        category,
        subCategory,
        confidence: 80,
        reasoning: `זוהתה תבנית בשם הקובץ: ${pattern.source}`,
        sources: ["File Name AI"],
        signalDetails: [],
      };
    }
  }
  return null;
}

/* ---------------- אות 5: הקשר המייל ---------------- */

function analyzeEmailSubjectAI(subject: string): AIClassificationResult | null {
  const lower = subject.toLowerCase();

  if (lower.includes("תזכורת") || lower.includes("reminder") || lower.includes("אחרון")) {
    return {
      category: "אחר",
      subCategory: "דורש בדיקה",
      confidence: 65,
      reasoning: "חשבונית עם תזכורת — ייתכן איחור בתשלום",
      sources: ["Email Context"],
      signalDetails: [],
    };
  }

  if (lower.includes("חשבונית עסקה") || lower.includes("tax invoice")) {
    return {
      category: "אחר",
      subCategory: "שונות",
      confidence: 50,
      reasoning: "חשבונית עסקה סטנדרטית",
      sources: ["Email Context"],
      signalDetails: [],
    };
  }

  return null;
}

/* ---------------- אות 6: ענף הלקוח ---------------- */

function analyzeByClientIndustry(clientIndustry: string, supplierName: string): AIClassificationResult | null {
  const lower = clientIndustry.toLowerCase();

  if (lower.includes("בניין") || lower.includes("construction")) {
    if (supplierName.includes("קבלן") || supplierName.toLowerCase().includes("contractor")) {
      return {
        category: "פרויקטים",
        subCategory: "קבלני משנה",
        confidence: 75,
        reasoning: "לקוח מתחום הבניין + ספק קבלן = קבלן משנה",
        sources: ["Industry Context"],
        signalDetails: [],
      };
    }
  }

  if (lower.includes("הייטק") || lower.includes("tech")) {
    if (supplierName.toLowerCase().includes("software") || supplierName.includes("תוכנה")) {
      return {
        category: "תוכנה",
        subCategory: "AI/SaaS",
        confidence: 80,
        reasoning: "חברת הייטק + ספק תוכנה = רישיון תוכנה",
        sources: ["Industry Context"],
        signalDetails: [],
      };
    }
  }

  return null;
}

/* ---------------- שילוב האותות: הצבעה משוקללת ---------------- */

function combineSignals(
  signals: Array<{ name: string; weight: number; result: AIClassificationResult | null }>,
): AIClassificationResult {
  const validSignals = signals.filter(
    (s) => s.result !== null && s.result.category !== "אחר",
  ) as Array<{ name: string; weight: number; result: AIClassificationResult }>;

  const signalDetails: SignalDetail[] = signals.map((s) => ({
    name: s.name,
    nameHe: AI_SOURCE_NAMES_HE[s.name] ?? s.name,
    weight: s.weight,
    votedFor: s.result && s.result.category !== "אחר" ? `${s.result.category} ‹ ${s.result.subCategory}` : null,
    confidence: s.result && s.result.category !== "אחר" ? s.result.confidence : null,
  }));

  if (validSignals.length === 0) {
    return {
      category: "אחר",
      subCategory: "דורש בדיקה",
      confidence: 0,
      reasoning: "לא נמצאו מספיק אותות לסיווג אוטומטי",
      sources: [],
      signalDetails,
    };
  }

  const scores: Record<string, { score: number; reasoning: string[]; sources: string[] }> = {};

  for (const signal of validSignals) {
    const key = `${signal.result.category}|${signal.result.subCategory}`;
    if (!scores[key]) scores[key] = { score: 0, reasoning: [], sources: [] };

    scores[key].score += signal.result.confidence * signal.weight;
    scores[key].reasoning.push(signal.result.reasoning);
    scores[key].sources.push(signal.result.sources[0]);
  }

  const bestMatch = Object.entries(scores).sort((a, b) => b[1].score - a[1].score)[0];
  const [category, subCategory] = bestMatch[0].split("|");
  const data = bestMatch[1];
  const totalWeight = validSignals.reduce((sum, s) => sum + s.weight, 0);

  return {
    category,
    subCategory,
    confidence: Math.round(data.score / totalWeight),
    reasoning: data.reasoning.join(" · "),
    sources: [...new Set(data.sources)],
    signalDetails,
  };
}
