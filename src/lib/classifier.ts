// ============================================================
// מנוע הסיווג — קטגוריות, חוקים אוטומטיים, מילון למידה, מרשם ע.מ.,
// חיפוש אינטרנט (מדומה) וניתוח שם קובץ
// ============================================================

import {
  CATEGORIES as CATEGORY_TREE,
  getAllCategoryValues,
  getSubCategories,
} from "./categories";
import { classifyByVatId, normalizeVatId, VAT_REGISTRY_SIZE } from "./vatMatcher";
import { classifyByFileName } from "./fileClassifier";
import { classifyWithAI, type AIClassificationResult } from "./aiClassifier";

export type ClassificationSource =
  | "Auto-Rule"
  | "Web-Lookup"
  | "Learned-Manual"
  | "Learned-Manual-Updated"
  | "Learned-Web"
  | "Manual-Override"
  | "File-Import"
  | "VAT-Registry"
  | "File-Name"
  | "AI-Engine";

export interface Classification {
  category: string;
  subCategory: string;
  confidence: number; // 0 = לא סווג
  source: ClassificationSource | null;
}

export interface InvoiceRow extends Classification {
  id: string;
  fileNumber: string;
  receivedDate: string; // ISO
  fileName: string;
  emailSubject: string;
  clientName: string;
  note: string;
  status: string;
  note2: string;
  invoiceNumber: string;
  invoiceDate: string; // ISO
  totalWithVat: number;
  currency: string;
  supplierName: string;
  supplierVatId: string;
  /** מזהה עוסק מנורמל (ספרות בלבד) — המפתח הראשי לזיהוי הספק */
  vatId: string;
  allocationNumber: string;
  journalEntry: string;
}

export interface LearnedMapping {
  category: string;
  subCategory: string;
  source: Exclude<ClassificationSource, "Auto-Rule">;
  updatedAt: string; // ISO
}

export interface WebResult {
  supplier: string;
  found: boolean;
  title: string;
  snippet: string;
  suggestedCat: string;
  suggestedSub: string;
}

// ---------------- קטגוריות ותתי-קטגוריות (נגזרות מהמקור הקנוני categories.ts) ----------------

export const CATEGORIES: Record<string, string[]> = Object.fromEntries(
  CATEGORY_TREE.map((c) => [c.value, getSubCategories(c.value).map((s) => s.value)]),
);

export const CATEGORY_NAMES: string[] = getAllCategoryValues();

// ---------------- מיפוי ספקים אמיתי (חיפוש אינטרנט מדומה) ----------------

const REAL_SUPPLIER_MAPPINGS: Record<
  string,
  { title: string; snippet: string; suggestedCat: string; suggestedSub: string }
> = {
  "נברשות חדרה לייט דיזיין": {
    title: "נברשות חדרה - חנות תאורה",
    snippet: "גופי תאורה מודרניים ועיצוב תאורה לבית ולעסק",
    suggestedCat: "ציוד משרדי",
    suggestedSub: "תאורה ועיצוב",
  },
  "גשמיות ורוחניות": {
    title: "גשמיות ורוחניות - מתנות ויהדות",
    snippet: "ספרי קודש, מתנות יהודיות, מזוזות ותשמישי קדושה",
    suggestedCat: "תרומות",
    suggestedSub: "מוסדות תורה",
  },
  'אתרוג משה - רפואה ופסיכותרפיה בע"מ': {
    title: "אתרוג משה - קליניקה לפסיכותרפיה",
    snippet: "טיפולים פסיכולוגיים וייעוץ רגשי פרטני",
    suggestedCat: "בריאות",
    suggestedSub: "טיפול פסיכולוגי",
  },
  'סתיו אל ניהול והשקעות בע"מ הבית הטכני': {
    title: "הבית הטכני - ניהול ואחזקה",
    snippet: "ניהול ואחזקה טכנית של מבני מגורים ומסחר",
    suggestedCat: "הוצאות אחזקה",
    suggestedSub: "ניהול בניין",
  },
  "אלון ירושלמי": {
    title: "אלון ירושלמי - קבלן בניין",
    snippet: "עבודות בניין, שיפוצים, איטום ונגרות",
    suggestedCat: "הוצאות אחזקה",
    suggestedSub: "שיפוצים ובניין",
  },
  'ג\'יטי גטאקסי סיסטמס בע"מ': {
    title: "Gett - מוניות ושירותי הסעה",
    snippet: "אפליקציה להזמנת מוניות, שליחויות והסעות עסקיות",
    suggestedCat: "הוצאות רכב",
    suggestedSub: "מוניות והסעות",
  },
  'דלקלומט בע"מ': {
    title: "דלקלומט - תחנת דלק",
    snippet: "רשת תחנות דלק וחנויות נוחות ברחבי ישראל",
    suggestedCat: "הוצאות רכב",
    suggestedSub: "דלק",
  },
  'הוט מובייל בע"מ': {
    title: "HOT Mobile - תקשורת סלולרית",
    snippet: "שירותי סלולר, אינטרנט וטלוויזיה",
    suggestedCat: "תקשורת",
    suggestedSub: "סלולר ואינטרנט",
  },
  "Anthropic, PBC": {
    title: "Anthropic - AI Safety Company",
    snippet: "Developing Claude AI assistant and safe artificial intelligence systems",
    suggestedCat: "תוכנה",
    suggestedSub: "AI/SaaS",
  },
  "נטי אלול מוסט": {
    title: "נטי אלול מוסט - מוסד תורני",
    snippet: "מוסד חינוכי תורני ללימודי קודש ומקצועות החול",
    suggestedCat: "תרומות",
    suggestedSub: "מוסדות תורה",
  },
  'דור אלון ניהול מתחמים קמעונאיים בע"מ': {
    title: "דור אלון - תחנות דלק וקמעונאות",
    snippet: "רשת תחנות דלק וחנויות נוחות",
    suggestedCat: "הוצאות רכב",
    suggestedSub: "דלק",
  },
  'באג מולטיסיסטם בע"מ': {
    title: "באג - מחשבים וציוד היקפי",
    snippet: "רשת חנויות למחשבים, ציוד היקפי ופתרונות IT",
    suggestedCat: "ציוד משרדי",
    suggestedSub: "מחשבים וציוד",
  },
  'קאבר שופ בע"מ': {
    title: "Cover Shop - כיסויים ואביזרים",
    snippet: "חנות לכיסויי ריהוט, טקסטיל ואביזרי בית",
    suggestedCat: "הוצאות משרד",
    suggestedSub: "אביזרים וטקסטיל",
  },
  'חברת דואר ישראל בע"מ': {
    title: "דואר ישראל - שירותי דואר ולוגיסטיקה",
    snippet: "שירותי משלוחים, דואר רשום ולוגיסטיקה",
    suggestedCat: "הוצאות משרד",
    suggestedSub: "דואר ומשלוחים",
  },
  'שטייגן בהיכלי תורה בע"מ': {
    title: "שטייגן בהיכלי תורה - מוסד תורני",
    snippet: "מוסד לימודי תורני וחינוכי",
    suggestedCat: "תרומות",
    suggestedSub: "מוסדות תורה",
  },
  'ספר לכל שיווק והפצה בע"מ': {
    title: "ספר לכל - הפצת ספרים",
    snippet: "חברת הפצה ושיווק של ספרי קודש וספרות תורנית",
    suggestedCat: "הוצאות משרד",
    suggestedSub: "ספרות והדפסה",
  },
  "אנגאו (אלי) פקדו מיזוג אוויר": {
    title: "אנגאו מיזוג אוויר - טכנאי מזגנים",
    snippet: "התקנה, תיקון ואחזקת מערכות מיזוג אוויר",
    suggestedCat: "הוצאות אחזקה",
    suggestedSub: "מיזוג אוויר",
  },
  'ברסיס פסטנרס בע"מ': {
    title: "Bersis Fasteners - אביזרי חיבור",
    snippet: "ייצור ושיווק של ברגים, אומים ואביזרי חיבור תעשייתיים",
    suggestedCat: "הוצאות אחזקה",
    suggestedSub: "אביזרי בניין",
  },
  "תחנת דיזול חדרה": {
    title: "תחנת דיזול חדרה - דלק לתעשייה",
    snippet: "תחנת תדלוק לדלקים תעשייתיים ודיזול",
    suggestedCat: "הוצאות רכב",
    suggestedSub: "דלק תעשייתי",
  },
  'קאר ווש מרקט בע"מ': {
    title: "Car Wash Market - שטיפת רכב",
    snippet: "שירותי שטיפת רכב וניקוי פנים וחוץ",
    suggestedCat: "הוצאות רכב",
    suggestedSub: "שטיפת רכב",
  },
  "עמית אחזקה וגינון": {
    title: "עמית אחזקה וגינון - שירותי אחזקה",
    snippet: "אחזקת מבנים, גינון וניקיון",
    suggestedCat: "הוצאות אחזקה",
    suggestedSub: "גינון ואחזקה",
  },
  "איוב זידאן חומרי בניין בע''מ": {
    title: "איוב זידאן - חומרי בניין",
    snippet: "אספקת חומרי בניין, ציוד וכלי עבודה",
    suggestedCat: "הוצאות אחזקה",
    suggestedSub: "חומרי בניין",
  },
  "סונול": {
    title: "סונול - תחנות דלק ואנרגיה",
    snippet: "רשת תחנות דלק, אנרגיה ירוקה וחנויות נוחות",
    suggestedCat: "הוצאות רכב",
    suggestedSub: "דלק",
  },
  'א.ד טקסי (2013) בע"מ': {
    title: "א.ד טקסי - שירותי מוניות",
    snippet: "שירותי הסעה ומוניות בחדרה והסביבה",
    suggestedCat: "הוצאות רכב",
    suggestedSub: "מוניות והסעות",
  },
  'אר אם אלקטרוניקס בע"מ': {
    title: "RM Electronics - ציוד אלקטרוני",
    snippet: "ייבוא ושיווק של ציוד אלקטרוני ורכיבים",
    suggestedCat: "ציוד משרדי",
    suggestedSub: "אלקטרוניקה",
  },
  'קפה זיכרון בע"מ': {
    title: "Cafe Zichron - בית קפה ומסעדה",
    snippet: "בית קפה, מסעדה ואירועים בזכרון יעקב",
    suggestedCat: "הוצאות משרד",
    suggestedSub: "כיבוד וקפה",
  },
  "כרמל מוצרים טבעיים": {
    title: "כרמל מוצרים טבעיים - מזון בריאות",
    snippet: "ייצור ושיווק של מוצרי מזון טבעיים ואורגניים",
    suggestedCat: "הוצאות משרד",
    suggestedSub: "מזון ובריאות",
  },
  "מוסך וחשמליה נוף הכרמל": {
    title: "מוסך נוף הכרמל - תיקוני רכב",
    snippet: "מוסך מורשה לתיקוני רכב, חשמל ומיזוג",
    suggestedCat: "הוצאות רכב",
    suggestedSub: "מוסך ותיקונים",
  },
  "מור השתלמות": {
    title: "מור השתלמות - קרן השתלמות",
    snippet: "ניהול קרנות השתלמות ופנסיה לעצמאים ושכירים",
    suggestedCat: "הוצאות משרד",
    suggestedSub: "השתלמות ופנסיה",
  },
  'מור גמל ופנסיה בע"מ': {
    title: "מור גמל ופנסיה - ביטוח פנסיוני",
    snippet: "ניהול ביטוח פנסיוני, גמל וקרנות השתלמות",
    suggestedCat: "הוצאות משרד",
    suggestedSub: "השתלמות ופנסיה",
  },
  "ר.ח לשיווק": {
    title: "ר.ח לשיווק - חברת שיווק",
    snippet: "שיווק והפצה של מוצרים שונים",
    suggestedCat: "הוצאות משרד",
    suggestedSub: "שיווק והפצה",
  },
  'לביא את לביא רו"ח': {
    title: "לביא את לביא - משרד רואי חשבון",
    snippet: "שירותי ראיית חשבון, ייעוץ מס וביקורת",
    suggestedCat: "הוצאות משרד",
    suggestedSub: "שירותי ראיית חשבון",
  },
  'אילנס קפה בע"מ': {
    title: "Ilans Coffee - רשת בתי קפה",
    snippet: "רשת בתי קפה ומאפיות",
    suggestedCat: "הוצאות משרד",
    suggestedSub: "כיבוד וקפה",
  },
  'הלל יפה קופי בע"מ': {
    title: "Hillel Yaffe Coffee - בית קפה",
    snippet: "בית קפה ומסעדה באזור חיפה",
    suggestedCat: "הוצאות משרד",
    suggestedSub: "כיבוד וקפה",
  },
  "גל רושנרוז": {
    title: "גל רושנרוז - עצמאי/עסק",
    snippet: "עסק עצמאי (יש לבדוק סיווג ידנית)",
    suggestedCat: "הוצאות משרד",
    suggestedSub: "שירותים כלליים",
  },
  "גיא בגינה": {
    title: "גיא בגינה - עיצוב גינות",
    snippet: "עיצוב, הקמה ואחזקת גינות ונוף",
    suggestedCat: "הוצאות אחזקה",
    suggestedSub: "גינון ואחזקה",
  },
  'אלון חברה לדלק בע"מ': {
    title: "אלון דלק - רשת תחנות דלק",
    snippet: "רשת תחנות דלק וחנויות נוחות",
    suggestedCat: "הוצאות רכב",
    suggestedSub: "דלק",
  },
  'קיי.אס.פי. חדרה מזרח בע"מ': {
    title: "KSP Hadera - מחשבים וציוד",
    snippet: "רשת חנויות למחשבים וציוד היקפי",
    suggestedCat: "ציוד משרדי",
    suggestedSub: "מחשבים וציוד",
  },
  'אייבורי מחשבים בע"מ': {
    title: "Ivory Computers - ציוד מחשוב",
    snippet: "ייבוא ושיווק של ציוד מחשוב ופתרונות IT",
    suggestedCat: "ציוד משרדי",
    suggestedSub: "מחשבים וציוד",
  },
  "חי מינס": {
    title: "חי מינס - עצמאי/עסק",
    snippet: "עסק עצמאי (יש לבדוק סיווג ידנית)",
    suggestedCat: "הוצאות משרד",
    suggestedSub: "שירותים כלליים",
  },
  'אברהם עמרם ובניו בע"מ': {
    title: "אברהם עמרם - קבלנות בניין",
    snippet: "עבודות בניין, שיפוצים וקבלנות",
    suggestedCat: "הוצאות אחזקה",
    suggestedSub: "שיפוצים ובניין",
  },
  "זיל הזול מקרו": {
    title: "Zil HaZol Macro - סיטונאות מזון",
    snippet: "סיטונאות מזון ומוצרי צריכה",
    suggestedCat: "הוצאות משרד",
    suggestedSub: "מזון וצריכה",
  },
  'שטראוס מים בע"מ': {
    title: "Strauss Water - פתרונות מים",
    snippet: "ברדי מים, מסננים ופתרונות שתייה",
    suggestedCat: "הוצאות משרד",
    suggestedSub: "מים ושתייה",
  },
  'דינמיקה רשת חנויות תקשורת בע"מ': {
    title: "Dinamica - חנויות תקשורת",
    snippet: "רשת חנויות לסלולר, אינטרנט וטלוויזיה",
    suggestedCat: "תקשורת",
    suggestedSub: "סלולר ואינטרנט",
  },
  "ImagineArt, Inc DBA Chatly": {
    title: "ImagineArt / Chatly - AI Art Tool",
    snippet: "AI-powered art generation and creative tools",
    suggestedCat: "תוכנה",
    suggestedSub: "AI/SaaS",
  },
  'הראל חברה לביטוח בע"מ': {
    title: "Harel Insurance - חברת ביטוח",
    snippet: "ביטוח רכב, דירה, בריאות וחיים",
    suggestedCat: "ביטוח",
    suggestedSub: "ביטוח רכב",
  },
  "טאחא ליזמות ודלקים בעמ": {
    title: "Taha Entrepreneurship & Fuels",
    snippet: "יזמות בתחום הדלקים ואנרגיה",
    suggestedCat: "הוצאות רכב",
    suggestedSub: "דלק",
  },
  "סניף חדרה": {
    title: "סניף חדרה - סניף בנק/דואר",
    snippet: "סניף מקומי בחדרה (יש לבדוק סיווג ידנית)",
    suggestedCat: "הוצאות משרד",
    suggestedSub: "בנקאות/דואר",
  },
  'סד"ש חדרה בע"מ': {
    title: "Sadash Hadera - שירותי דואר",
    snippet: "שירותי דואר, שליחויות ולוגיסטיקה בחדרה",
    suggestedCat: "הוצאות משרד",
    suggestedSub: "דואר ומשלוחים",
  },
  "שוורץ איגנט": {
    title: "Dr. Ignatz Schwarz - רופא/מקצוען",
    snippet: "שירותים רפואיים או מקצועיים (יש לבדוק סיווג ידנית)",
    suggestedCat: "בריאות",
    suggestedSub: "שירותים רפואיים",
  },
  'פנגו פיי אנד גו בע"מ': {
    title: "Pango Pay & Go - חניה דיגיטלית",
    snippet: "אפליקציה לתשלום חניה דיגיטלי",
    suggestedCat: "הוצאות רכב",
    suggestedSub: "חניה",
  },
  "מאיר ילנה": {
    title: "Dr. Yelena Meir - רופאה",
    snippet: "שירותים רפואיים / פתולוגיה",
    suggestedCat: "בריאות",
    suggestedSub: "שירותים רפואיים",
  },
  'שניידר פתרונות מחשוב בע"מ': {
    title: "Schneider Computing Solutions",
    snippet: "פתרונות מחשוב, שרתים ותשתיות IT",
    suggestedCat: "ציוד משרדי",
    suggestedSub: "מחשבים וציוד",
  },
  "ידיעות אחרונות": {
    title: "Yedioth Ahronoth - עיתון ומדיה",
    snippet: "עיתון יומי, פלטפורמת חדשות ומדיה דיגיטלית",
    suggestedCat: "הוצאות משרד",
    suggestedSub: "מנויים ומדיה",
  },
  "ריווחית תכנות עסקי 1999 בע''מ": {
    title: "Rivhit Business Programming",
    snippet: "פיתוח תוכנה עסקית ופתרונות ERP",
    suggestedCat: "תוכנה",
    suggestedSub: "תוכנה עסקית",
  },
  "משרד התחבורה והבטיחות בדרכים": {
    title: "Ministry of Transport - Government",
    snippet: "אגרות רישוי, ביטוח חובה ושירותי תחבורה ממשלתיים",
    suggestedCat: "הוצאות רכב",
    suggestedSub: "אגרות ורישוי",
  },
  "עמותת להושיט יד": {
    title: "Lahoshit Yad Association - Charity",
    snippet: "עמותה למתן סיוע ותרומות לקהילה",
    suggestedCat: "תרומות",
    suggestedSub: "עמותות וסיוע",
  },
  'התותח אביזרי מיזוג ומזגנים בע"מ': {
    title: "HaTotach AC Accessories",
    snippet: "אביזרים, חלפים והתקנת מערכות מיזוג אוויר",
    suggestedCat: "הוצאות אחזקה",
    suggestedSub: "מיזוג אוויר",
  },
  'גולן טלקום בע"מ': {
    title: "Golan Telecom - ספקית תקשורת",
    snippet: "שירותי סלולר, אינטרנט וטלוויזיה",
    suggestedCat: "תקשורת",
    suggestedSub: "סלולר ואינטרנט",
  },
  "הגרעין": {
    title: "הגרעין - רשת מחשבים וציוד היקפי",
    snippet: "רשת חנויות למחשבים, ציוד היקפי, קונסולות ומוצרי אלקטרוניקה",
    suggestedCat: "ציוד משרדי",
    suggestedSub: "מחשבים וציוד",
  },
  "ז.ק. 2 שושי קריסטל": {
    title: "שושי קריסטל - כלי קריסטל ומתנות",
    snippet: "כלי קריסטל, זכוכית, מתנות ואביזרים לבית ולמשרד",
    suggestedCat: "הוצאות משרד",
    suggestedSub: "אביזרים וטקסטיל",
  },
  "המרכז לעזרי שליחות - מ.ל.ש.": {
    title: "מ.ל.ש - המרכז לעזרי שליחות",
    snippet: "שירותי שליחויות, הפצה ולוגיסטיקה לעסקים ומוסדות",
    suggestedCat: "הוצאות משרד",
    suggestedSub: "דואר ומשלוחים",
  },
  "יוניברסל מוטורס": {
    title: "יוניברסל מוטורס - יבואנית רכב",
    snippet: "יבוא ושיווק רכבים, מרכזי שירות, מוסכים וחלפים",
    suggestedCat: "הוצאות רכב",
    suggestedSub: "מוסך ותיקונים",
  },
  "איתוראן": {
    title: "איתוראן - איתור ומיגון רכבים",
    snippet: "מערכות איתור, מיגון וטלמטיקה לרכבים פרטיים ומסחריים",
    suggestedCat: "הוצאות רכב",
    suggestedSub: "איתור ומעקב",
  },

  // ================= קמעונאות מזון ומשקאות (COGS) =================
  "בשמונו נתנאל": {
    title: "בשמונו - בית מאפה ומזון",
    snippet: "מאפייה, קונדיטוריה ומוצרי מזון בנתנאל",
    suggestedCat: "קניות",
    suggestedSub: "מוצרי מזון",
  },
  "סולו שטיל": {
    title: "סולו שטיל - יבוא ושיווק מזון",
    snippet: "יבוא ושיווק מוצרי מזון, חלב ומוצרים קפואים",
    suggestedCat: "קניות",
    suggestedSub: "מוצרי מזון",
  },
  "סולו שטיל שיווק יוצאו מחלבים בע״מ": {
    title: "סולו שטיל - יבוא ושיווק מזון",
    snippet: "יבוא ושיווק מוצרי מזון, חלב ומוצרים קפואים",
    suggestedCat: "קניות",
    suggestedSub: "מוצרי מזון",
  },
  "שופרסל": {
    title: "שופרסל - רשת סופרמרקטים",
    snippet: "רשת הקמעונאות הגדולה בישראל — מזון, משקאות ומוצרי צריכה",
    suggestedCat: "קניות",
    suggestedSub: "מוצרי מזון",
  },
  "רמי לוי": {
    title: "רמי לוי - שיווק השקמה",
    snippet: "רשת סופרמרקטים ושיווק מזון במחירים תחרותיים",
    suggestedCat: "קניות",
    suggestedSub: "מוצרי מזון",
  },
  "יוחננוף": {
    title: "יוחננוף - רשת מזון",
    snippet: "רשת סופרמרקטים למזון ומוצרי צריכה",
    suggestedCat: "קניות",
    suggestedSub: "מוצרי מזון",
  },
  "סטארקיסט": {
    title: "StarKist - שימורי דגים",
    snippet: "שימורי טונה ודגים",
    suggestedCat: "קניות",
    suggestedSub: "מוצרי מזון",
  },
  "יוניליוור": {
    title: "Unilever - מוצרי צריכה",
    snippet: "מוצרי מזון, טיפוח וניקיון",
    suggestedCat: "קניות",
    suggestedSub: "מוצרי צריכה",
  },
  "שטראוס": {
    title: "שטראוס גרופ - מזון ומשקאות",
    snippet: "מוצרי חלב, קפה, חטיפים ומשקאות",
    suggestedCat: "קניות",
    suggestedSub: "מוצרי מזון",
  },
  "תנובה": {
    title: "תנובה - מוצרי חלב",
    snippet: "מוצרי חלב, גבינות וביצים",
    suggestedCat: "קניות",
    suggestedSub: "מוצרי מזון",
  },
  "אסם": {
    title: "אסם - מוצרי מזון",
    snippet: "פסטה, חטיפים, דגנים ומזון ארוז",
    suggestedCat: "קניות",
    suggestedSub: "מוצרי מזון",
  },
  "תלמה": {
    title: "תלמה - דגנים וקמח",
    snippet: "קמח, דגנים, פתיתים ומוצרי מאפה",
    suggestedCat: "קניות",
    suggestedSub: "מוצרי מזון",
  },
  "קוקה קולה ישראל": {
    title: "Coca-Cola Israel - משקאות קלים",
    snippet: "ייצור ושיווק משקאות קלים",
    suggestedCat: "קניות",
    suggestedSub: "משקאות",
  },
  "טמפו": {
    title: "טמפו - מבשלת בירה ומשקאות",
    snippet: "בירה, משקאות קלים ומים",
    suggestedCat: "קניות",
    suggestedSub: "משקאות",
  },
  "יפאורה תבורי": {
    title: "יפאורה תבורי - משקאות",
    snippet: "ייבוא ושיווק משקאות, בירות ויין",
    suggestedCat: "קניות",
    suggestedSub: "משקאות",
  },
  "בירה מרקט": {
    title: "בירה מרקט - חנות משקאות",
    snippet: "חנות משקאות, בירות ואלכוהול",
    suggestedCat: "הוצאות משרד",
    suggestedSub: "כיבוד וקפה",
  },

  // ================= מוצרי צריכה וטיפוח =================
  "פוראוור ליווינג פרודקטס": {
    title: "Forever Living Products - מוצרי בריאות",
    snippet: "חברת שיווק למוצרי בריאות, תוספים וטיפוח על בסיס אלוורה",
    suggestedCat: "קניות",
    suggestedSub: "מוצרי צריכה",
  },
  "פוראוור ליווינג פרודקטס ישראל": {
    title: "Forever Living Products Israel - מוצרי בריאות",
    snippet: "חברת שיווק למוצרי בריאות, תוספים וטיפוח על בסיס אלוורה",
    suggestedCat: "קניות",
    suggestedSub: "מוצרי צריכה",
  },
  "אפריל": {
    title: "אפריל - רשת פארם וטיפוח",
    snippet: "מוצרי טיפוח, קוסמטיקה והיגיינה",
    suggestedCat: "קניות",
    suggestedSub: "מוצרי טיפוח והיגיינה",
  },

  // ================= אופנה וביגוד =================
  "קסטרו": {
    title: "קסטרו - אופנה",
    snippet: "רשת אופנה, ביגוד והנעלה",
    suggestedCat: "קניות",
    suggestedSub: "ביגוד והנעלה",
  },
  "פוקס": {
    title: "Fox - אופנה",
    snippet: "רשת אופנה וביגוד",
    suggestedCat: "קניות",
    suggestedSub: "ביגוד והנעלה",
  },
  "הודיס": {
    title: "Hoodies - אופנה צעירה",
    snippet: "רשת אופנה וביגוד",
    suggestedCat: "קניות",
    suggestedSub: "ביגוד והנעלה",
  },
  "רנואר": {
    title: "Renuar - אופנה",
    snippet: "רשת אופנה וביגוד",
    suggestedCat: "קניות",
    suggestedSub: "ביגוד והנעלה",
  },
  "זארה": {
    title: "Zara - אופנה",
    snippet: "רשת אופנה עולמית",
    suggestedCat: "קניות",
    suggestedSub: "ביגוד והנעלה",
  },
  "H&M": {
    title: "H&M - אופנה",
    snippet: "רשת אופנה עולמית",
    suggestedCat: "קניות",
    suggestedSub: "ביגוד והנעלה",
  },
  "גולף": {
    title: "גולף - אופנה",
    snippet: "רשת אופנה וביגוד",
    suggestedCat: "קניות",
    suggestedSub: "ביגוד והנעלה",
  },

  // ================= ריהוט, בית וחומרי בניין =================
  "איקאה": {
    title: "IKEA - ריהוט ואבזור לבית",
    snippet: "רשת ריהוט, אבזור ואביזרים לבית",
    suggestedCat: "קניות",
    suggestedSub: "ריהוט לבית",
  },
  "עצמל'ה": {
    title: "עצמל'ה - ריהוט",
    snippet: "רשת ריהוט ואבזור לבית",
    suggestedCat: "קניות",
    suggestedSub: "ריהוט לבית",
  },
  "הום סנטר": {
    title: "Home Center - עשה זאת בעצמך",
    snippet: "רשת חומרי בניין, עשה-זאת-בעצמך ואבזור לבית",
    suggestedCat: "קניות",
    suggestedSub: "חומרי בניין",
  },
  "אייס": {
    title: "Ace - חומרי בניין וכלים",
    snippet: "רשת חומרי בניין, כלים ואבזור",
    suggestedCat: "קניות",
    suggestedSub: "חומרי בניין",
  },
  "טמבור": {
    title: "טמבור - צבעים וחומרי בניין",
    snippet: "יצרנית צבעים, טיח וחומרי בניין",
    suggestedCat: "קניות",
    suggestedSub: "חומרי בניין",
  },
  "נירלט": {
    title: "נירלט - צבעים",
    snippet: "יצרנית צבעים וחומרי צביעה",
    suggestedCat: "קניות",
    suggestedSub: "חומרי בניין",
  },
  "משביר לצרכן": {
    title: "משביר לצרכן - כלבו",
    snippet: "רשת כלבו — אופנה, בית, קוסמטיקה ומזון",
    suggestedCat: "קניות",
    suggestedSub: "קניות כלליות",
  },

  // ================= תקשורת =================
  "בזק": {
    title: "בזק - תקשורת ואינטרנט",
    snippet: "טלפוניה, אינטרנט ותקשורת",
    suggestedCat: "תקשורת",
    suggestedSub: "סלולר ואינטרנט",
  },
  "הוט": {
    title: "HOT - טלוויזיה ואינטרנט",
    snippet: "טלוויזיה בכבלים, אינטרנט וסלולר",
    suggestedCat: "תקשורת",
    suggestedSub: "סלולר ואינטרנט",
  },
  "פרטנר": {
    title: "Partner - סלולר",
    snippet: "שירותי סלולר, אינטרנט וסיבים",
    suggestedCat: "תקשורת",
    suggestedSub: "סלולר ואינטרנט",
  },
  "סלקום": {
    title: "Cellcom - סלולר",
    snippet: "שירותי סלולר ותקשורת",
    suggestedCat: "תקשורת",
    suggestedSub: "סלולר ואינטרנט",
  },
  "פלאפון": {
    title: "Pelephone - סלולר",
    snippet: "שירותי סלולר ותקשורת",
    suggestedCat: "תקשורת",
    suggestedSub: "סלולר ואינטרנט",
  },

  // ================= מיזוג אוויר ואחזקה =================
  "אלקטרה": {
    title: "אלקטרה - מיזוג אוויר וחשמל",
    snippet: "מערכות מיזוג אוויר, חשמל ואנרגיה",
    suggestedCat: "הוצאות אחזקה",
    suggestedSub: "מיזוג אוויר",
  },
  "תדיראן": {
    title: "תדיראן - מיזוג אוויר",
    snippet: "מזגנים ומערכות מיזוג אוויר",
    suggestedCat: "הוצאות אחזקה",
    suggestedSub: "מיזוג אוויר",
  },

  // ================= דלק =================
  "פז": {
    title: "פז - תחנות דלק",
    snippet: "רשת תחנות דלק וחנויות נוחות",
    suggestedCat: "הוצאות רכב",
    suggestedSub: "דלק",
  },
  "דלק": {
    title: "דלק - תחנות דלק",
    snippet: "רשת תחנות דלק וחנויות נוחות",
    suggestedCat: "הוצאות רכב",
    suggestedSub: "דלק",
  },
  "ניצת הדובדבן": {
    title: "ניצת הדובדבן - תחנת דלק",
    snippet: "תחנת דלק וחנויות נוחות",
    suggestedCat: "הוצאות רכב",
    suggestedSub: "דלק",
  },

  // ================= מסעדות, קפה וכיבוד =================
  "ארומה": {
    title: "ארומה אספרסו בר - בית קפה",
    snippet: "רשת בתי קפה ומזון מהיר",
    suggestedCat: "הוצאות משרד",
    suggestedSub: "כיבוד וקפה",
  },
  "ארומה אספרסו בר": {
    title: "ארומה אספרסו בר - בית קפה",
    snippet: "רשת בתי קפה ומזון מהיר",
    suggestedCat: "הוצאות משרד",
    suggestedSub: "כיבוד וקפה",
  },
  "גרג": {
    title: "גרג - בית קפה",
    snippet: "רשת בתי קפה ומסעדות",
    suggestedCat: "הוצאות משרד",
    suggestedSub: "כיבוד וקפה",
  },
  "מקדונלדס": {
    title: "McDonald's - מזון מהיר",
    snippet: "רשת מזון מהיר",
    suggestedCat: "הוצאות משרד",
    suggestedSub: "כיבוד וקפה",
  },
  "בורגר קינג": {
    title: "Burger King - מזון מהיר",
    snippet: "רשת מזון מהיר",
    suggestedCat: "הוצאות משרד",
    suggestedSub: "כיבוד וקפה",
  },
  "פלאפל": {
    title: "פלאפל - מזון מהיר",
    snippet: "דוכן/מסעדת פלאפל ומזון מהיר",
    suggestedCat: "הוצאות משרד",
    suggestedSub: "כיבוד וקפה",
  },
  "קפה קפה": {
    title: "קפה קפה - בית קפה",
    snippet: "רשת בתי קפה",
    suggestedCat: "הוצאות משרד",
    suggestedSub: "כיבוד וקפה",
  },

  // ================= שירותים כלליים =================
  "טל אדי": {
    title: "טל אדי - עסק/שירות",
    snippet: "עסק עצמאי או נותן שירותים מקצועיים",
    suggestedCat: "הוצאות משרד",
    suggestedSub: "שירותים מקצועיים",
  },

  "באג מולטיסיסטם": {
    title: "באג - מחשבים וציוד היקפי",
    snippet: "רשת חנויות למחשבים, ציוד היקפי ופתרונות IT",
    suggestedCat: "ציוד משרדי",
    suggestedSub: "מחשבים וציוד",
  },
  "דור אלון ניהול מתחמים קמעונאיים בעמ": {
    title: "דור אלון - תחנות דלק וקמעונאות",
    snippet: "רשת תחנות דלק וחנויות נוחות",
    suggestedCat: "הוצאות רכב",
    suggestedSub: "דלק",
  },
  'דור אלון ניהול מתחמים קמעונאים בע"מ': {
    title: "דור אלון - תחנות דלק וקמעונאות",
    snippet: "רשת תחנות דלק וחנויות נוחות",
    suggestedCat: "הוצאות רכב",
    suggestedSub: "דלק",
  },
  'קפה זכרון בע"מ': {
    title: "Cafe Zichron - בית קפה ומסעדה",
    snippet: "בית קפה, מסעדה ואירועים בזכרון יעקב",
    suggestedCat: "הוצאות משרד",
    suggestedSub: "כיבוד וקפה",
  },
  'נספרסו ישראל בע"מ': {
    title: "Nespresso Israel - קפה ומכונות",
    snippet: "מכונות קפה, קפסולות ואביזרים",
    suggestedCat: "הוצאות משרד",
    suggestedSub: "כיבוד וקפה",
  },
  "Fast Servers": {
    title: "Fast Servers - אחסון ושרתים",
    snippet: "שירותי אחסון אתרים ושרתים וירטואליים",
    suggestedCat: "תוכנה",
    suggestedSub: "שרתים ואחסון",
  },
  'מושב עין עירון מושב עובדים להתיישבות שיתופית בע"מ': {
    title: "מושב עין עירון - אגודה שיתופית",
    snippet: "מושב שיתופי, חקלאות ואחזקה",
    suggestedCat: "הוצאות אחזקה",
    suggestedSub: "אחזקת מבנים",
  },
};

// ---------------- זיהוי ספקים עמיד לשיבושים (Fuzzy) ----------------

/**
 * נרמול שם ספק להשוואה: מסיר סיומות משפטיות (בע"מ/בע״מ/Ltd/Inc),
 * מרכאות וגרשיים, סימני פיסוק ושנים — כך ששמות עם כתיב חלופי יזוהו.
 */
export function normalizeSupplierName(raw: string): string {
  return (raw ?? "")
    .replace(/[״"׳'`]/g, "")
    .replace(/[().,\-–—_/\\:;[\]{}]/g, " ")
    .replace(/בע״מ|בע"מ|בעמ|בע"ם/g, " ")
    .replace(/\b(ltd|limited|llc|inc|corp|pbc|co)\b/gi, " ")
    .replace(/\b(19|20)\d{2}\b/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

/**
 * ציון דמיון בין שני שמות מנורמלים:
 * 1. התאמה מלאה → 1
 * 2. הכלה (שם אחד בתוך השני) עם יחס אורך סביר → 0.95
 * 3. חפיפת טוקנים (F-score) → מעל 0.66 נחשב להתאמה
 */
function fuzzyScore(query: string, candidate: string): number {
  if (!query || !candidate) return 0;
  if (query === candidate) return 1;
  if (query.includes(candidate) || candidate.includes(query)) {
    const shorter = Math.min(query.length, candidate.length);
    const longer = Math.max(query.length, candidate.length);
    if (shorter / longer >= 0.6) return 0.95;
  }
  const qt = new Set(query.split(" ").filter((t) => t.length > 1));
  const ct = new Set(candidate.split(" ").filter((t) => t.length > 1));
  if (qt.size <= 1 || ct.size === 0) return 0; // שם קצר מדי — דורש התאמה מדויקת
  let inter = 0;
  qt.forEach((t) => {
    if (ct.has(t)) inter += 1;
  });
  if (inter === 0) return 0;
  const recall = inter / qt.size;
  const precision = inter / ct.size;
  return (2 * recall * precision) / (recall + precision);
}

type SupplierWebData = {
  title: string;
  snippet: string;
  suggestedCat: string;
  suggestedSub: string;
};

/**
 * חיפוש ספק במאגר האינטרנט: תחילה התאמה מדויקת, ואם לא נמצאה —
 * התאמה מעורפלת עמידה לסיומות, מרכאות וטוקנים עודפים.
 */
export function lookupSupplierWeb(
  supplier: string,
): { key: string; viaFuzzy: boolean; data: SupplierWebData } | null {
  const exact = REAL_SUPPLIER_MAPPINGS[supplier];
  if (exact) return { key: supplier, viaFuzzy: false, data: exact };

  const nq = normalizeSupplierName(supplier);
  if (!nq) return null;
  let best: { key: string; score: number } | null = null;
  for (const key of Object.keys(REAL_SUPPLIER_MAPPINGS)) {
    const score = fuzzyScore(nq, normalizeSupplierName(key));
    if (score >= 0.66 && (!best || score > best.score)) {
      best = { key, score };
    }
  }
  if (!best) return null;
  return { key: best.key, viaFuzzy: true, data: REAL_SUPPLIER_MAPPINGS[best.key] };
}

/** האם השם מופיע במאגר הספקים בדיוק כפי שנכתב (לפני נרמול) */
export function isExactSupplierKey(supplier: string): boolean {
  return Object.prototype.hasOwnProperty.call(REAL_SUPPLIER_MAPPINGS, supplier);
}

/**
 * התאמה מעורפלת בלבד (ללא בדיקת התאמה מדויקת).
 * מחזיר את המפתח הקנוני במאגר ואת ציון הדמיון — לשימוש הדיאגנוסטיקה והבדיקות.
 */
export function fuzzyMatchSupplier(supplier: string): { key: string; score: number } | null {
  const nq = normalizeSupplierName(supplier);
  if (!nq) return null;
  let best: { key: string; score: number } | null = null;
  for (const key of Object.keys(REAL_SUPPLIER_MAPPINGS)) {
    const score = fuzzyScore(nq, normalizeSupplierName(key));
    if (score >= 0.66 && (!best || score > best.score)) {
      best = { key, score };
    }
  }
  return best;
}

// ---------------- חוקים אוטומטיים (Auto-Rule) ----------------

interface AutoRule {
  pattern: RegExp;
  category: string;
  sub: string;
  confidence: number;
}

const AUTO_RULES: AutoRule[] = [
  { pattern: /דיזול/, category: "הוצאות רכב", sub: "דלק תעשייתי", confidence: 66 },
  { pattern: /דלק|סונול|פז\s/, category: "הוצאות רכב", sub: "דלק", confidence: 74 },
  { pattern: /פנגו|חניה/, category: "הוצאות רכב", sub: "חניה", confidence: 75 },
  { pattern: /טקסי|גטאקסי|מוניות|הסעות/, category: "הוצאות רכב", sub: "מוניות והסעות", confidence: 72 },
  { pattern: /איתוראן|איתור|ituran|טלמטיקה|מיגון רכב/i, category: "הוצאות רכב", sub: "איתור ומעקב", confidence: 80 },
  { pattern: /מוטורס|מכוניות|יבואנית רכב|motors/i, category: "הוצאות רכב", sub: "מוסך ותיקונים", confidence: 74 },
  { pattern: /שליחויות|שליח|courier|delivery/i, category: "הוצאות משרד", sub: "דואר ומשלוחים", confidence: 76 },
  { pattern: /מוסך/, category: "הוצאות רכב", sub: "מוסך ותיקונים", confidence: 76 },
  { pattern: /קאר ווש|שטיפת רכב/, category: "הוצאות רכב", sub: "שטיפת רכב", confidence: 70 },
  { pattern: /משרד התחבורה|רישוי|אגרות/, category: "הוצאות רכב", sub: "אגרות ורישוי", confidence: 82 },
  { pattern: /ליסינג|השכרת רכב/, category: "הוצאות רכב", sub: "ליסינג והשכרה", confidence: 78 },
  { pattern: /מיזוג|מזגן/, category: "הוצאות אחזקה", sub: "מיזוג אוויר", confidence: 78 },
  { pattern: /גינון|גינה|גנן/, category: "הוצאות אחזקה", sub: "גינון ואחזקה", confidence: 73 },
  { pattern: /חומרי בניין/, category: "הוצאות אחזקה", sub: "חומרי בניין", confidence: 74 },
  { pattern: /בניין|שיפוצ|קבלן|איטום/, category: "הוצאות אחזקה", sub: "שיפוצים ובניין", confidence: 71 },
  { pattern: /ניקיון|פוליש/, category: "הוצאות אחזקה", sub: "ניקיון", confidence: 72 },
  { pattern: /הדברה/, category: "הוצאות אחזקה", sub: "הדברה", confidence: 76 },
  { pattern: /מעלית/, category: "הוצאות אחזקה", sub: "מעליות", confidence: 78 },
  { pattern: /אבטחה|שמירה/, category: "הוצאות אחזקה", sub: "אבטחה", confidence: 68 },
  { pattern: /תאורה|נברשות|לייט/, category: "ציוד משרדי", sub: "תאורה ועיצוב", confidence: 77 },
  { pattern: /מחשב|אלקטרוניק/, category: "ציוד משרדי", sub: "מחשבים וציוד", confidence: 74 },
  { pattern: /מדפסת|סורק/, category: "ציוד משרדי", sub: "מדפסות וסורקים", confidence: 74 },
  { pattern: /סלולר|טלקום|תקשורת|דינמיקה|הוט/, category: "תקשורת", sub: "סלולר ואינטרנט", confidence: 76 },
  { pattern: /דומיין|אחסון אתר/, category: "תקשורת", sub: "דומיינים ואחסון", confidence: 74 },
  { pattern: /תכנות|תוכנה/, category: "תוכנה", sub: "תוכנה עסקית", confidence: 68 },
  { pattern: /אנטי וירוס|סייבר|אבטחת מידע/, category: "תוכנה", sub: "אבטחת מידע", confidence: 78 },
  { pattern: /רפוא|פסיכ|קליניק/, category: "בריאות", sub: "טיפול פסיכולוגי", confidence: 62 },
  { pattern: /שיניים/, category: "בריאות", sub: "שיניים", confidence: 78 },
  { pattern: /אופטיק|משקפיים/, category: "בריאות", sub: "ראייה ואופטיקה", confidence: 78 },
  { pattern: /ביטוח לאומי/, category: "מיסים ואגרות", sub: "ביטוח לאומי", confidence: 82 },
  { pattern: /מס הכנסה|רשות המסים/, category: "מיסים ואגרות", sub: "מס הכנסה", confidence: 78 },
  { pattern: /הלוואה|משכנתא|ריבית/, category: "הלוואות ומימון", sub: "ריבית", confidence: 76 },
  { pattern: /משכורת|תלוש/, category: "משכורות ושכר", sub: "שכר עובדים", confidence: 70 },
  { pattern: /מלון|צימר/, category: "נסיעות ולינה", sub: "מלונות", confidence: 76 },
  { pattern: /טיסה|ארקיע|אל על|ישראייר/, category: "נסיעות ולינה", sub: "טיסות", confidence: 78 },
  { pattern: /רכבת|אגד/, category: "נסיעות ולינה", sub: "רכבות ואוטובוסים", confidence: 72 },
  { pattern: /קורס|סדנה|כנס/, category: "הדרכה והשתלמויות", sub: "קורסים", confidence: 66 },
  { pattern: /הראל|ביטוח/, category: "ביטוח", sub: "ביטוח רכב", confidence: 58 },
  { pattern: /שכירות|שכר דירה/, category: "הוצאות משרד", sub: "שכירות", confidence: 84 },
  { pattern: /פרסום|גוגל|פייסבוק|אינסטגרם|דיגיטל/, category: "הוצאות משרד", sub: "פרסום ודיגיטל", confidence: 74 },
  { pattern: /עורך דין|עו"ד|ייעוץ משפטי/, category: "הוצאות משרד", sub: "ייעוץ משפטי", confidence: 78 },
  { pattern: /ריהוט|כיסא|שולחן/, category: "הוצאות משרד", sub: "ריהוט משרדי", confidence: 70 },
  { pattern: /קפה|קופי/, category: "הוצאות משרד", sub: "כיבוד וקפה", confidence: 71 },
  { pattern: /דואר/, category: "הוצאות משרד", sub: "דואר ומשלוחים", confidence: 75 },
  { pattern: /מים/, category: "הוצאות משרד", sub: "מים ושתייה", confidence: 69 },
  { pattern: /ידיעות|עיתון/, category: "הוצאות משרד", sub: "מנויים ומדיה", confidence: 72 },
  { pattern: /עמותת|להושיט|תרומה/, category: "תרומות", sub: "עמותות וסיוע", confidence: 80 },
];

export function autoClassify(supplier: string): Classification | null {
  for (const rule of AUTO_RULES) {
    if (rule.pattern.test(supplier)) {
      return {
        category: rule.category,
        subCategory: rule.sub,
        confidence: rule.confidence,
        source: "Auto-Rule",
      };
    }
  }
  return null;
}

export const UNCLASSIFIED: Classification = {
  category: "",
  subCategory: "",
  confidence: 0,
  source: null,
};

// ---------------- מילון למידה (localStorage) ----------------

const STORAGE_KEY = "learned_mappings";

export function loadMappings(): Record<string, LearnedMapping> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, LearnedMapping>;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export function saveMappings(mappings: Record<string, LearnedMapping>): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(mappings));
  } catch {
    /* storage unavailable — ממשיכים בלי שמירה */
  }
}

export function clearMappings(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* noop */
  }
}

// ---------------- שרשרת הסיווג ----------------

/**
 * סיווג שורה לפי סדר עדיפויות:
 * 1. מילון למידה (החלטה מפורשת של המשתמש) — נבדק גם מול השם הקנוני מהמרשם
 * 2. מרשם מזהי עוסק (VAT) — מפתח ראשי, עמיד לשיבושי כתיב בשם הספק
 * 3. חוקים אוטומטיים לפי מילות מפתח בשם
 * 4. ניתוח שם הקובץ המקורי (fallback אחרון)
 * 5. לא מסווג
 */
export function classifyRow(
  supplier: string,
  mappings: Record<string, LearnedMapping>,
  vatId?: string,
  fileName?: string,
): Classification {
  // מעקב דיאגנוסטי: מתעד כל שיטה שנוסתה ומדוע נכשלה — נכתב לקונסול לכל חשבונית
  const tried: string[] = [];
  const learned = resolveLearned(supplier, mappings, vatId);
  if (learned) {
    console.debug(
      `[classify] "${supplier}" ⇒ ${learned.source} › ${learned.category} (${learned.subCategory}) — נמצא מיפוי נלמד, שאר השיטות דולגו`,
    );
    return {
      category: learned.category,
      subCategory: learned.subCategory,
      confidence: learned.source === "Web-Lookup" ? 92 : 100,
      source: learned.source,
    };
  }
  tried.push(Object.keys(mappings).length === 0 ? "מילון-למידה: ריק" : "מילון-למידה: אין מיפוי לספק");

  const vatHit = vatId ? classifyByVatId(vatId) : null;
  if (vatHit) {
    console.debug(
      `[classify] "${supplier}" ⇒ VAT-Registry › ${vatHit.cat} (${vatHit.sub}) [${tried.join(" · ")} → ע.מ. ${vatId}: נמצא במרשם]`,
    );
    return { category: vatHit.cat, subCategory: vatHit.sub, confidence: 97, source: "VAT-Registry" };
  }
  tried.push(vatId ? `ע.מ. ${vatId}: לא במרשם` : "ע.מ.: לא סופק");

  // מאגר אינטליגנציית הספקים — התאמה מעורפלת עמידה לסיומות ולכתיב חלופי
  const webHit = lookupSupplierWeb(supplier);
  if (webHit) {
    tried.push(
      webHit.viaFuzzy ? `מאגר-ספקים: התאמה מעורפלת ≈ "${webHit.key}"` : "מאגר-ספקים: התאמה מדויקת",
    );
    console.debug(
      `[classify] "${supplier}" ⇒ Web-Lookup › ${webHit.data.suggestedCat} (${webHit.data.suggestedSub}) [${tried.join(" · ")}]`,
    );
    return {
      category: webHit.data.suggestedCat,
      subCategory: webHit.data.suggestedSub,
      confidence: 88,
      source: "Web-Lookup",
    };
  }
  tried.push("מאגר-ספקים: לא נמצא (גם בהתאמה מעורפלת)");

  const byName = autoClassify(supplier);
  if (byName) {
    tried.push("חוקים-אוטומטיים: נמצאה התאמה");
    console.debug(
      `[classify] "${supplier}" ⇒ Auto-Rule › ${byName.category} (${byName.subCategory}) [${tried.join(" · ")}]`,
    );
    return byName;
  }
  tried.push(`חוקים-אוטומטיים: ${AUTO_RULES.length} חוקים נבדקו, ללא התאמה`);

  const byFile = fileName ? classifyByFileName(fileName) : null;
  if (byFile) {
    tried.push(`שם-קובץ "${fileName}": נמצאה תבנית מוכרת`);
    console.debug(
      `[classify] "${supplier}" ⇒ File-Name › ${byFile.category} (${byFile.subCategory}) [${tried.join(" · ")}]`,
    );
    return {
      category: byFile.category,
      subCategory: byFile.subCategory,
      confidence: byFile.confidence,
      source: "File-Name",
    };
  }
  tried.push(fileName ? `שם-קובץ "${fileName}": ללא תבנית מוכרת` : "שם-קובץ: לא סופק");

  console.debug(
    `[classify] "${supplier}" ⇒ לא סווג [${tried.join(" · ")}] — ממתין למעבר מנוע ה-AI או לבדיקה ידנית`,
  );
  return { ...UNCLASSIFIED };
}

/** איתור מיפוי נלמד: לפי שם הספק, ואם לא נמצא — לפי השם הקנוני שמזוהה דרך ע.מ. */
function resolveLearned(
  supplier: string,
  mappings: Record<string, LearnedMapping>,
  vatId?: string,
): LearnedMapping | undefined {
  if (mappings[supplier]) return mappings[supplier];
  if (vatId) {
    const canonical = classifyByVatId(vatId)?.supplierName;
    if (canonical && canonical !== supplier && mappings[canonical]) return mappings[canonical];
  }
  return undefined;
}

/** האם המקור נובע מהחלטת משתמש (ולא מסיווג מכונה)? */
export function isUserTouchedSource(source: ClassificationSource | null): boolean {
  return (
    source === "Learned-Manual" ||
    source === "Learned-Manual-Updated" ||
    source === "Learned-Web" ||
    source === "Manual-Override" ||
    source === "File-Import"
  );
}

/**
 * סיווג חשבונית בודדת:
 * קטגוריה קיימת (למשל File-Import מהקובץ המקורי) נשמרת כפי שהיא.
 */
export function classifyInvoice(
  row: InvoiceRow,
  mappings: Record<string, LearnedMapping>,
): InvoiceRow {
  if (row.category) return row;
  // תאימות לאחור: שורות ישנות ללא vatId — מנרמלים מהשדה הגולמי
  const vid = row.vatId || normalizeVatId(row.supplierVatId);
  return { ...row, vatId: vid, ...classifyRow(row.supplierName, mappings, vid, row.fileName) };
}

/**
 * איחוד חשבוניות עם מילון הלמידה:
 * ספק שקיים במילון → המיפוי הנלמד גובר על הסיווג האוטומטי (אך לא על File-Import).
 */
export function mergeWithLearnedMappings(
  invoices: InvoiceRow[],
  learnedMappings: Record<string, LearnedMapping>,
): InvoiceRow[] {
  return invoices.map((row) => {
    if (row.source === "File-Import") return row;
    const vid = row.vatId || normalizeVatId(row.supplierVatId);
    // המיפוי הנלמד נבדק גם מול השם הקנוני שזוהה דרך ע.מ. (עמיד לשיבושי כתיב)
    const learned = resolveLearned(row.supplierName, learnedMappings, vid);
    if (!learned) return row;
    return {
      ...row,
      vatId: vid,
      category: learned.category,
      subCategory: learned.subCategory,
      confidence: learned.source === "Web-Lookup" ? 92 : 100,
      source: learned.source,
    };
  });
}

// ---------------- חיפוש אינטרנט מדומה ----------------

export function mockWebSearch(supplier: string): Promise<WebResult> {
  const delay = 260 + Math.random() * 460;
  return new Promise((resolve) => {
    window.setTimeout(() => {
      // זיהוי עמיד: תחילה התאמה מדויקת, ואם לא — התאמה מעורפלת
      const hit = lookupSupplierWeb(supplier);
      if (hit) {
        resolve({ supplier, found: true, ...hit.data });
      } else {
        resolve({
          supplier,
          found: false,
          title: `${supplier} — אין תוצאות מהימנות`,
          snippet: "לא נמצא מידע ציבורי מספק על הספק. מומלץ לבדוק את המלצת מנוע ה־AI או לסווג ידנית.",
          suggestedCat: "הוצאות משרד",
          suggestedSub: "שירותים כלליים",
        });
      }
    }, delay);
  });
}

/** חיפוש סינכרוני במאגר הספקים — מחזיר תוצאה מיידית ללא השהיה */
export function getWebSearchResult(supplierName: string): {
  title: string;
  snippet: string;
  suggestedCat: string;
  suggestedSub: string;
  found: boolean;
  /** השם הקנוני במאגר — כשההתאמה הושגה דרך זיהוי מעורפל */
  matchedAlias?: string;
} {
  const hit = lookupSupplierWeb(supplierName);
  if (hit) {
    return {
      ...hit.data,
      found: true,
      matchedAlias: hit.viaFuzzy ? hit.key : undefined,
    };
  }
  return {
    title: "לא נמצא מידע",
    snippet: "לא נמצא מידע על ספק זה במאגר. מומלץ לבדוק את המלצת מנוע ה־AI למטה או לסווג ידנית.",
    suggestedCat: "לא ידוע",
    suggestedSub: "דורש בדיקה",
    found: false,
  };
}

// ---------------- עזרי תצוגה ----------------

export const SOURCE_META: Record<
  ClassificationSource,
  { label: string; chip: string; dot: string }
> = {
  "Auto-Rule": {
    label: "חוק אוטומטי",
    chip: "bg-pine-100 text-pine-700 border-pine-200",
    dot: "bg-pine-500",
  },
  "Web-Lookup": {
    label: "חיפוש אינטרנט",
    chip: "bg-[#e3edf1] text-[#20556b] border-[#bcd4dd]",
    dot: "bg-[#3d7d95]",
  },
  "Learned-Manual": {
    label: "נלמד ידנית",
    chip: "bg-gold-100 text-gold-700 border-gold-300",
    dot: "bg-gold-500",
  },
  "Learned-Manual-Updated": {
    label: "עודכן מהמילון",
    chip: "bg-[#f5ead0] text-[#7a5a12] border-[#e3cf9a]",
    dot: "bg-[#b8860b]",
  },
  "Learned-Web": {
    label: "נלמד מהאינטרנט",
    chip: "bg-[#e3e9f5] text-[#2c4a8a] border-[#bccbe8]",
    dot: "bg-[#4a6db5]",
  },
  "Manual-Override": {
    label: "עקיפה ידנית",
    chip: "bg-[#f4e5dd] text-[#8a4a22] border-[#e0c1ae]",
    dot: "bg-[#c06a35]",
  },
  "File-Import": {
    label: "מהקובץ המקורי",
    chip: "bg-[#eae7dd] text-[#5d5748] border-[#d5d0bf]",
    dot: "bg-[#8a826c]",
  },
  "VAT-Registry": {
    label: "מרשם ע.מ.",
    chip: "bg-[#eae6f3] text-[#5b4678] border-[#cdc3e0]",
    dot: "bg-[#7a5fa0]",
  },
  "File-Name": {
    label: "משם הקובץ",
    chip: "bg-[#e2efe9] text-[#1f5c4d] border-[#b9d8cc]",
    dot: "bg-[#2f7d68]",
  },
  "AI-Engine": {
    label: "מנוע AI",
    chip: "bg-[#f3e9f6] text-[#6d3a80] border-[#d9c2e2]",
    dot: "bg-[#8e4ba6]",
  },
};

export function confidenceTone(value: number): "good" | "warn" | "bad" {
  if (value >= 90) return "good";
  if (value >= 60) return "warn";
  return "bad";
}

const TONE_STYLES: Record<
  "good" | "warn" | "bad",
  { pill: string; bar: string; text: string }
> = {
  good: { pill: "bg-[#e4f2e7] border-[#b7dcc0]", bar: "bg-good", text: "text-good" },
  warn: { pill: "bg-[#fbeedd] border-[#ecd0a8]", bar: "bg-warn", text: "text-warn" },
  bad: { pill: "bg-[#f9e4e2] border-[#eec0bb]", bar: "bg-bad", text: "text-bad" },
};

export function toneStyles(tone: "good" | "warn" | "bad") {
  return TONE_STYLES[tone];
}

export function formatILS(value: number): string {
  return new Intl.NumberFormat("he-IL", {
    style: "currency",
    currency: "ILS",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

export function formatAmount(value: number, currency: string): string {
  if (currency === "ILS") return formatILS(value);
  const symbol = currency === "USD" ? "$" : currency === "EUR" ? "€" : currency + " ";
  return (
    symbol +
    new Intl.NumberFormat("he-IL", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(value)
  );
}

/** DD.MM.YYYY — ריק → מקף, לא תקין → מוחזר כפי שהוא */
export function formatDate(dateStr: string): string {
  if (!dateStr) return "—";
  const clean = dateStr.includes("T") ? dateStr.slice(0, 10) : dateStr;
  const d = new Date(clean + "T00:00:00");
  if (Number.isNaN(d.getTime())) return dateStr;
  return `${String(d.getDate()).padStart(2, "0")}.${String(d.getMonth() + 1).padStart(2, "0")}.${d.getFullYear()}`;
}

// ============================================================
// מצב בדיקה — הרצת כל שיטות הסיווג צעד־אחר־צעד עם דיווח מפורט
// ============================================================

export type TraceStatus = "success" | "failed" | "skipped";

export interface TraceStep {
  /** שם השיטה להצגה */
  method: string;
  status: TraceStatus;
  /** מה קרה בצעד זה — כולל סיבת הכישלון או הדילוג */
  detail: string;
  durationMs: number;
  result?: {
    category: string;
    subCategory: string;
    confidence: number;
    source: ClassificationSource;
  };
}

export interface ClassificationTrace {
  supplier: string;
  steps: TraceStep[];
  /** ההחלטה הסופית (השיטה הראשונה שהכריעה) — null אם אף שיטה לא הכריעה */
  final: TraceStep["result"] | null;
  totalMs: number;
}

const wait = (ms: number) => new Promise<void>((r) => window.setTimeout(r, ms));

/**
 * מריץ את כל שיטות הסיווג על ספק נתון ומדווח על כל צעד:
 * מילון למידה → ע.מ. → מאגר (מדויק) → מאגר (מעורפל) → חוקים אוטומטיים →
 * שם קובץ → מנוע AI → מקורות חיצוניים.
 * הקורא מקבל עדכון חי לכל צעד דרך onStep.
 */
export async function runClassificationTrace(opts: {
  supplier: string;
  vatId?: string;
  fileName?: string;
  amount?: number;
  mappings: Record<string, LearnedMapping>;
  onStep?: (step: TraceStep) => void;
}): Promise<ClassificationTrace> {
  const { supplier, vatId, fileName, amount, mappings, onStep } = opts;
  const steps: TraceStep[] = [];
  const t0 = performance.now();
  let final: TraceStep["result"] | null = null;

  const tick = (start: number) => Math.max(1, Math.round(performance.now() - start));
  const push = (step: TraceStep) => {
    steps.push(step);
    onStep?.(step);
    if (!final && step.status === "success" && step.result) final = step.result;
  };

  console.groupCollapsed(`[classify:test] בדיקת סיווג: "${supplier}"`);

  // 1 — מילון למידה
  let s = performance.now();
  const learned = resolveLearned(supplier, mappings, vatId);
  if (learned) {
    push({
      method: "מילון למידה",
      status: "success",
      detail: `נמצא מיפוי נשמר (${SOURCE_META[learned.source].label}) — ${learned.category} › ${learned.subCategory}`,
      durationMs: tick(s),
      result: {
        category: learned.category,
        subCategory: learned.subCategory,
        confidence: learned.source === "Web-Lookup" ? 92 : 100,
        source: learned.source,
      },
    });
  } else {
    push({
      method: "מילון למידה",
      status: "failed",
      detail:
        Object.keys(mappings).length === 0
          ? "המילון ריק — עדיין לא נלמדו מיפויים"
          : "אין מיפוי נשמר עבור ספק זה (נבדק גם מול שם קנוני דרך ע.מ.)",
      durationMs: tick(s),
    });
  }

  // 2 — מרשם ע.מ.
  await wait(110);
  s = performance.now();
  if (!vatId) {
    push({ method: "מרשם ע.מ.", status: "skipped", detail: "לא הוזן מספר עוסק — הצעד דולג", durationMs: tick(s) });
  } else {
    const vatHit = classifyByVatId(vatId);
    if (vatHit) {
      push({
        method: "מרשם ע.מ.",
        status: "success",
        detail: `ע.מ. ${vatId} זוהה כ"${vatHit.supplierName}" — ${vatHit.cat} › ${vatHit.sub}`,
        durationMs: tick(s),
        result: { category: vatHit.cat, subCategory: vatHit.sub, confidence: 97, source: "VAT-Registry" },
      });
    } else {
      push({
        method: "מרשם ע.מ.",
        status: "failed",
        detail: `ע.מ. ${vatId} אינו מופיע במרשם (${VAT_REGISTRY_SIZE} מזהים רשומים)`,
        durationMs: tick(s),
      });
    }
  }

  // 3 — מאגר ספקים: התאמה מדויקת
  await wait(110);
  s = performance.now();
  const exact = isExactSupplierKey(supplier);
  if (exact) {
    const hit = lookupSupplierWeb(supplier)!;
    push({
      method: "מאגר ספקים · מדויק",
      status: "success",
      detail: `"${supplier}" מופיע במאגר בדיוק כפי שנכתב`,
      durationMs: tick(s),
      result: {
        category: hit.data.suggestedCat,
        subCategory: hit.data.suggestedSub,
        confidence: 88,
        source: "Web-Lookup",
      },
    });
  } else {
    push({
      method: "מאגר ספקים · מדויק",
      status: "failed",
      detail: `"${supplier}" אינו מופיע במאגר כפי שנכתב`,
      durationMs: tick(s),
    });
  }

  // 4 — מאגר ספקים: התאמה מעורפלת
  await wait(110);
  s = performance.now();
  if (exact) {
    push({ method: "מאגר ספקים · מעורפל", status: "skipped", detail: "דולג — כבר נמצאה התאמה מדויקת", durationMs: tick(s) });
  } else {
    const fm = fuzzyMatchSupplier(supplier);
    if (fm) {
      const hit = lookupSupplierWeb(supplier)!;
      push({
        method: "מאגר ספקים · מעורפל",
        status: "success",
        detail: `התאמה ל"${fm.key}" בציון דמיון ${(fm.score * 100).toFixed(0)}% (סף: 66%)`,
        durationMs: tick(s),
        result: {
          category: hit.data.suggestedCat,
          subCategory: hit.data.suggestedSub,
          confidence: 88,
          source: "Web-Lookup",
        },
      });
    } else {
      push({
        method: "מאגר ספקים · מעורפל",
        detail: "אף מפתח במאגר לא עבר את סף הדמיון (66%) לאחר נרמול סיומות ומרכאות",
        status: "failed",
        durationMs: tick(s),
      });
    }
  }

  // 5 — חוקים אוטומטיים
  await wait(110);
  s = performance.now();
  const byRule = autoClassify(supplier);
  if (byRule) {
    push({
      method: "חוקים אוטומטיים",
      status: "success",
      detail: `חוק מילת מפתח הכריע: ${byRule.category} › ${byRule.subCategory}`,
      durationMs: tick(s),
      result: {
        category: byRule.category,
        subCategory: byRule.subCategory,
        confidence: byRule.confidence,
        source: "Auto-Rule",
      },
    });
  } else {
    push({
      method: "חוקים אוטומטיים",
      status: "failed",
      detail: `${AUTO_RULES.length} חוקי מילות מפתח נבדקו — אף תבנית לא תאמה את השם`,
      durationMs: tick(s),
    });
  }

  // 6 — שם קובץ
  await wait(110);
  s = performance.now();
  if (!fileName) {
    push({ method: "שם קובץ", status: "skipped", detail: "לא הוזן שם קובץ — הצעד דולג", durationMs: tick(s) });
  } else {
    const byFile = classifyByFileName(fileName);
    if (byFile) {
      push({
        method: "שם קובץ",
        status: "success",
        detail: `התבנית "${byFile.matchedKeywords.join(", ")}" זוהתה בשם "${fileName}"`,
        durationMs: tick(s),
        result: {
          category: byFile.category,
          subCategory: byFile.subCategory,
          confidence: byFile.confidence,
          source: "File-Name",
        },
      });
    } else {
      push({
        method: "שם קובץ",
        status: "failed",
        detail: `"${fileName}" לא הכיל אף תבנית מוכרת`,
        durationMs: tick(s),
      });
    }
  }

  // 7 — מנוע AI (רב־אותות, אסינכרוני)
  s = performance.now();
  let aiRes: AIClassificationResult | null = null;
  try {
    aiRes = await classifyWithAI({
      supplierName: supplier,
      vatId: vatId || undefined,
      amount: amount ?? 0,
      fileName: fileName || undefined,
    });
  } catch {
    aiRes = null;
  }
  if (aiRes && aiRes.confidence >= 55 && aiRes.category !== "אחר") {
    push({
      method: "מנוע AI",
      status: "success",
      detail: `${aiRes.reasoning.slice(0, 140)}`,
      durationMs: tick(s),
      result: {
        category: aiRes.category,
        subCategory: aiRes.subCategory,
        confidence: Math.min(aiRes.confidence, 88),
        source: "AI-Engine",
      },
    });
  } else {
    push({
      method: "מנוע AI",
      status: "failed",
      detail: aiRes
        ? `האותות לא עברו את הסף (ביטחון ${aiRes.confidence}%) — ${aiRes.reasoning.slice(0, 110)}`
        : "מנוע ה־AI לא הצליח להריץ הסקה",
      durationMs: tick(s),
    });
  }

  // 8 — מקורות חיצוניים (הדמיה — דורש מפתח API לסריקה אמיתית)
  s = performance.now();
  await wait(320);
  const probe = lookupSupplierWeb(supplier) ?? (vatId ? classifyByVatId(vatId) : null);
  if (probe) {
    push({
      method: "מקורות חיצוניים",
      status: "success",
      detail: "פרופיל עסקי נמצא ברשם החברות + מאגר העוסקים (מצב הדמיה — אין מפתח Google Places)",
      durationMs: tick(s),
    });
  } else {
    push({
      method: "מקורות חיצוניים",
      status: "failed",
      detail: "אין רישום ציבורי תואם · סריקה אמיתית דורשת מפתח API",
      durationMs: tick(s),
    });
  }

  const totalMs = Math.round(performance.now() - t0);
  // ההכרעה הסופית: תוצאת ההצלחה הראשונה (לפי סדר העדיפויות של המנוע)
  const verdict = steps.find((st) => st.status === "success" && st.result)?.result ?? null;
  steps.forEach((st) =>
    console.debug(
      `[classify:test] ${st.method}: ${st.status.toUpperCase()} (${st.durationMs}ms) — ${st.detail}`,
    ),
  );
  console.debug(
    verdict
      ? `[classify:test] הכרעה: ${verdict.source} › ${verdict.category} (${verdict.subCategory}) · ביטחון ${verdict.confidence}% · סה"כ ${totalMs}ms`
      : `[classify:test] לא הושגה הכרעה — נדרשת בחירה ידנית · סה"כ ${totalMs}ms`,
  );
  console.groupEnd();

  return { supplier, steps, final: verdict, totalMs };
}
