// ============================================================
// מנוע סיווג לפי שם הקובץ המקורי — שכבת fallback אחרונה
// מנתח שמות כמו "electricity_bill_2026.pdf" או "חשבון_חשמל_ינואר.pdf"
// נכנס לפעולה רק כשמילון הלמידה, מרשם הע.מ. וחוקי השם לא הכריעו
// ============================================================

export interface FileNameClassification {
  category: string;
  subCategory: string;
  confidence: number;
  source: "File-Name";
  matchedKeywords: string[];
}

interface FileRule {
  keywords: string[];
  category: string;
  subCategory: string;
  confidence: number;
}

const FILE_KEYWORD_RULES: FileRule[] = [
  // חשמל ומים
  {
    keywords: ["חשמל", "electricity", "electric", "power", "energy", "חברת החשמל", "iec"],
    category: "הוצאות אחזקה",
    subCategory: "חשמל ומים",
    confidence: 85,
  },
  {
    keywords: ["מים", "water", "תאגיד מים", "מי אביבים", "גלים"],
    category: "הוצאות אחזקה",
    subCategory: "חשמל ומים",
    confidence: 85,
  },
  {
    keywords: ["ארנונה", "ארנונ", "municipal", "tax", "עירייה", "מונס"],
    category: "הוצאות אחזקה",
    subCategory: "ארנונה ואגרות",
    confidence: 90,
  },
  // תקשורת
  {
    keywords: ["סלולר", "cellular", "mobile", "phone", "בזק", "bezeq", "הוט", "hot", "פרטנר", "partner", "פלאפון", "pelephone", "גולן", "golan"],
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
    keywords: ["רכב", "car", "vehicle", "ביטוח רכב", "car insurance", "דלק", "fuel", "gas", "סונול", "פז", "דור אלון", "sonol", "paz"],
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
  // קניות — רכישות מלאי וחומרים למכירה/לייצור (COGS)
  {
    keywords: ["מלאי", "inventory", "סחורה", "merchandise", "סיטונאי", "wholesale", "stock"],
    category: "קניות",
    subCategory: "מלאי למכירה",
    confidence: 88,
  },
  {
    keywords: ["חומרי גלם", "raw materials", "raw_materials", "חומר גלם"],
    category: "קניות",
    subCategory: "חומרי גלם",
    confidence: 90,
  },
  {
    keywords: ["אריזות", "אריזה", "packaging", "cartons", "קרטונים"],
    category: "קניות",
    subCategory: "אריזות ואריזה",
    confidence: 85,
  },
  {
    keywords: ["מכונות", "machinery", "machine", "ציוד ייצור", "production"],
    category: "קניות",
    subCategory: "ציוד ומכונות",
    confidence: 82,
  },
  {
    keywords: ["ירקות", "vegetables", "פירות", "produce", "משק חקלאי", "תוצרת חקלאית"],
    category: "קניות",
    subCategory: "מזון למכירה",
    confidence: 85,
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
    keywords: ['עו"ד', "עורך דין", "lawyer", "law", 'רו"ח', "רואה חשבון", "accountant", "accounting", "ייעוץ", "consulting"],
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

/**
 * מילה לטינית קצרה דורשת גבולות מילה שלמים — אחרת "tax" יתפוס "taxi".
 * מקפים/קווים תחתונים/רווחים שקולים זה לזה: "super-pharm" ≡ "super_pharm", "סופר-פארם" ≡ "סופר_פארם".
 */
function keywordToPattern(kw: string): RegExp {
  const escaped = kw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const flexible = escaped.replace(/[-_\s]+/g, "[-_\\s]*");
  if (/^[a-z0-9]+$/i.test(kw) && kw.length <= 4) {
    return new RegExp(`(^|[^a-z0-9])${flexible}($|[^a-z0-9])`, "i");
  }
  return new RegExp(flexible, "i");
}

const COMPILED_RULES = FILE_KEYWORD_RULES.map((rule) => ({
  ...rule,
  patterns: rule.keywords.map((kw) => ({ kw, re: keywordToPattern(kw) })),
}));

export function classifyByFileName(fileName: string): FileNameClassification | null {
  if (!fileName) return null;

  // נרמול: אותיות קטנות, הסרת סיומת, אחידות גרשיים
  const normalized = fileName
    .toLowerCase()
    .replace(/\.[^.]+$/, "")
    .replace(/[״"]/g, '"')
    .replace(/׳/g, "'");

  for (const rule of COMPILED_RULES) {
    const matchedKeywords = rule.patterns.filter((p) => p.re.test(normalized)).map((p) => p.kw);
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
