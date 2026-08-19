// ============================================================
// מנוע סיווג לפי שם הקובץ המקורי — שכבת "רמז אחרון"
// מופעלת רק כשמילון הלמידה, מרשם הע.מ. והחוקים האוטומטיים לא הכריעו
// ============================================================

export interface FileNameClassification {
  category: string;
  subCategory: string;
  confidence: number;
  source: string;
  matchedKeywords: string[];
}

interface FileNameRule {
  keywords: string[];
  category: string;
  subCategory: string;
  confidence: number;
}

const FILE_KEYWORD_RULES: FileNameRule[] = [
  // חשמל ומים
  {
    keywords: ["חשמל", "electricity", "electric", "power", "energy", "חברת החשמל", "iec"],
    category: "הוצאות משרד",
    subCategory: "חשמל ומים",
    confidence: 85,
  },
  {
    keywords: ["מים", "water", "תאגיד מים", "מי אביבים", "גלים"],
    category: "הוצאות משרד",
    subCategory: "חשמל ומים",
    confidence: 85,
  },
  {
    keywords: ["ארנונה", "ארנונ", "municipal", "tax", "עירייה", "מונס"],
    category: "הוצאות משרד",
    subCategory: "ארנונה ואגרות",
    confidence: 90,
  },
  // תקשורת
  {
    keywords: [
      "סלולר", "cellular", "mobile", "phone", "בזק", "bezeq", "הוט", "hot",
      "פרטנר", "partner", "פלאפון", "pelephone", "גולן", "golan",
    ],
    category: "תקשורת",
    subCategory: "סלולר ואינטרנט",
    confidence: 85,
  },
  {
    keywords: ["אינטרנט", "internet", "broadband", "סיבים", "fiber"],
    category: "תקשורת",
    subCategory: "סלולר ואינטרנט",
    confidence: 85,
  },
  // רכב
  {
    keywords: [
      "רכב", "car", "vehicle", "ביטוח רכב", "car insurance", "דלק", "fuel",
      "gas", "סונול", "פז", "דור אלון", "sonol", "paz",
    ],
    category: "הוצאות רכב",
    subCategory: "דלק",
    confidence: 80,
  },
  {
    keywords: ["חניה", "parking", "פנגו", "pango", "חניון"],
    category: "הוצאות רכב",
    subCategory: "חניה",
    confidence: 90,
  },
  {
    keywords: ["מוסך", "garage", "repair", "תיקון", "טסט", "test"],
    category: "הוצאות רכב",
    subCategory: "מוסך ותיקונים",
    confidence: 85,
  },
  // בריאות
  {
    keywords: ["רופא", "doctor", "medical", "בריאות", "health", "קופה", "כללית", "מכבי", "לאומית", "מאוחדת"],
    category: "בריאות",
    subCategory: "שירותים רפואיים",
    confidence: 85,
  },
  {
    keywords: ["תרופה", "pharmacy", "בית מרקחת", "סופר-פארם", "super-pharm"],
    category: "בריאות",
    subCategory: "תרופות ובריאות",
    confidence: 90,
  },
  // מסעדות וכיבוד
  {
    keywords: ["מסעדה", "restaurant", "קפה", "cafe", "coffee", "כיבוד", "food", "זומטו", "wolt", "תן ביס"],
    category: "הוצאות משרד",
    subCategory: "כיבוד וקפה",
    confidence: 80,
  },
  // שירותים מקצועיים
  {
    keywords: ["עו״ד", "עורך דין", "lawyer", "law", "רו״ח", "רואה חשבון", "accountant", "accounting", "ייעוץ", "consulting"],
    category: "הוצאות משרד",
    subCategory: "שירותים מקצועיים",
    confidence: 85,
  },
  // שכירות
  {
    keywords: ["שכירות", "rent", "lease", "חוזה שכירות"],
    category: "הוצאות משרד",
    subCategory: "שכירות",
    confidence: 90,
  },
  // ביטוח
  {
    keywords: ["ביטוח", "insurance", "הראל", "harel", "מנורה", "menora", "כלל", "clal", "הפניקס", "phoenix"],
    category: "ביטוח",
    subCategory: "ביטוח כללי",
    confidence: 85,
  },
  // תרומות
  {
    keywords: ["תרומה", "donation", "צדקה", "charity", "עמותה", "מוסד תורני", "ישיבה"],
    category: "תרומות",
    subCategory: "עמותות וסיוע",
    confidence: 85,
  },
  // מחשבים וטכנולוגיה
  {
    keywords: ["מחשב", "computer", "software", "תוכנה", "אפל", "apple", "מיקרוסופט", "microsoft", "אמזון", "amazon", "aws"],
    category: "ציוד משרדי",
    subCategory: "מחשבים וציוד",
    confidence: 80,
  },
  // דואר ומשלוחים
  {
    keywords: ["דואר", "post", "shipping", "משלוח", "ups", "dhl", "fedex", "שליח"],
    category: "הוצאות משרד",
    subCategory: "דואר ומשלוחים",
    confidence: 85,
  },
];

/** נרמול קל: גרשיים עבריים/אנגליים וסימני ציטוט — כדי ש"עו"ד" יימצא בכל וריאנט */
const stripQuotes = (s: string) => s.replace(/[׳״'"ײ\u2018\u2019\u201C\u201D`]/g, "");

/**
 * ניתוח שם הקובץ המקורי והצעת סיווג לפי מילות מפתח (עברית ואנגלית).
 * מחזיר null אם אף כלל לא התאים.
 */
export function classifyByFileName(fileName: string): FileNameClassification | null {
  if (!fileName) return null;

  // נרמול: אותיות קטנות, הסרת סיומת קובץ, איחוד סימני ציטוט
  const normalized = stripQuotes(fileName.toLowerCase().replace(/\.[^.]+$/, ""));

  for (const rule of FILE_KEYWORD_RULES) {
    const matchedKeywords = rule.keywords.filter((keyword) =>
      normalized.includes(stripQuotes(keyword.toLowerCase())),
    );

    if (matchedKeywords.length > 0) {
      return {
        category: rule.category,
        subCategory: rule.subCategory,
        confidence: rule.confidence,
        source: "File-Name",
        matchedKeywords,
      };
    }
  }

  return null;
}

/** מספר כללי המילים — לצורכי תצוגה */
export const FILE_NAME_RULES_COUNT = FILE_KEYWORD_RULES.length;
