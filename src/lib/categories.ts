// ============================================================
// טקסונומיית קטגוריות ותתי-קטגוריות — המקור הקנוני היחיד באפליקציה
// מכסה את הוצאות העסק הנפוצות עבור הנהלת חשבונות ישראלית (עוסקים ועסקים קטנים-בינוניים)
// ============================================================

export interface CategoryOption {
  value: string;
  label: string;
  subCategories: SubCategoryOption[];
}

export interface SubCategoryOption {
  value: string;
  label: string;
}

export const CATEGORIES: CategoryOption[] = [
  {
    // רכישות מלאי וחומרים למכירה או לייצור — Cost of Goods Sold
    value: "קניות",
    label: "קניות",
    subCategories: [
      { value: "חומרי בניין", label: "חומרי בניין" },
      { value: "חומרי גלם", label: "חומרי גלם" },
      { value: "מלאי למכירה", label: "מלאי למכירה" },
      { value: "מזון למכירה", label: "מזון למכירה" },
      { value: "ציוד ומכונות", label: "ציוד ומכונות" },
      { value: "אביזרים וחלפים", label: "אביזרים וחלפים" },
      { value: "אריזות ואריזה", label: "אריזות ואריזה" },
      { value: "דלק למכירה", label: "דלק למכירה" },
      { value: "מוצרים חקלאיים", label: "מוצרים חקלאיים" },
      { value: "טקסטיל ובדים", label: "טקסטיל ובדים" },
      { value: "כימיקלים", label: "כימיקלים" },
      { value: "קניות כלליות", label: "קניות כלליות" },
      { value: "מוצרי מזון", label: "מוצרי מזון" },
      { value: "משקאות", label: "משקאות" },
      { value: "ביגוד והנעלה", label: "ביגוד והנעלה" },
      { value: "מוצרי טיפוח והיגיינה", label: "מוצרי טיפוח והיגיינה" },
      { value: "ריהוט לבית", label: "ריהוט לבית" },
      { value: "מוצרי צריכה", label: "מוצרי צריכה" },
    ],
  },
  {
    value: "הוצאות רכב",
    label: "הוצאות רכב",
    subCategories: [
      { value: "דלק", label: "דלק" },
      { value: "חניה", label: "חניה" },
      { value: "אגרות ורישוי", label: "אגרות ורישוי" },
      { value: "ביטוח רכב", label: "ביטוח רכב" },
      { value: "מוסך ותיקונים", label: "מוסך ותיקונים" },
      { value: "ליסינג והשכרה", label: "ליסינג והשכרה" },
      { value: "מימון רכב", label: "מימון רכב" },
      { value: "שטיפת רכב", label: "שטיפת רכב" },
      { value: "מוניות והסעות", label: "מוניות והסעות" },
      { value: "דלק תעשייתי", label: "דלק תעשייתי" },
      { value: "איתור ומעקב", label: "איתור ומעקב" },
    ],
  },
  {
    value: "הוצאות אחזקה",
    label: "הוצאות אחזקה",
    subCategories: [
      { value: "שיפוצים ובניין", label: "שיפוצים ובניין" },
      { value: "מיזוג אוויר", label: "מיזוג אוויר" },
      { value: "חשמל ומים", label: "חשמל ומים" },
      { value: "ארנונה ואגרות", label: "ארנונה ואגרות" },
      { value: "גינון ואחזקה", label: "גינון ואחזקה" },
      { value: "ניקיון", label: "ניקיון" },
      { value: "אבטחה", label: "אבטחה" },
      { value: "הדברה", label: "הדברה" },
      { value: "מעליות", label: "מעליות" },
      { value: "ניהול בניין", label: "ניהול בניין" },
      { value: "חומרי בניין", label: "חומרי בניין" },
      { value: "אביזרי בניין", label: "אביזרי בניין" },
      { value: "אחזקת מבנים", label: "אחזקת מבנים" },
    ],
  },
  {
    value: "הוצאות משרד",
    label: "הוצאות משרד",
    subCategories: [
      { value: "שכירות", label: "שכירות" },
      { value: "כיבוד וקפה", label: "כיבוד וקפה" },
      { value: "דואר ומשלוחים", label: "דואר ומשלוחים" },
      { value: "ספרות והדפסה", label: "ספרות והדפסה" },
      { value: "מנויים ומדיה", label: "מנויים ומדיה" },
      { value: "שירותים מקצועיים", label: "שירותים מקצועיים" },
      { value: "שיווק והפצה", label: "שיווק והפצה" },
      { value: "פרסום ודיגיטל", label: "פרסום ודיגיטל" },
      { value: "ייעוץ משפטי", label: "ייעוץ משפטי" },
      { value: "ייעוץ עסקי", label: "ייעוץ עסקי" },
      { value: "השתלמות ופנסיה", label: "השתלמות ופנסיה" },
      { value: "שירותי ראיית חשבון", label: "שירותי ראיית חשבון" },
      { value: "בנקאות/דואר", label: "בנקאות/דואר" },
      { value: "אביזרים וטקסטיל", label: "אביזרים וטקסטיל" },
      { value: "מזון וצריכה", label: "מזון וצריכה" },
      { value: "מזון ובריאות", label: "מזון ובריאות" },
      { value: "מים ושתייה", label: "מים ושתייה" },
      { value: "שירותים כלליים", label: "שירותים כלליים" },
      { value: "ציוד משרדי", label: "ציוד משרדי" },
      { value: "ריהוט משרדי", label: "ריהוט משרדי" },
    ],
  },
  {
    value: "ציוד משרדי",
    label: "ציוד משרדי",
    subCategories: [
      { value: "מחשבים וציוד", label: "מחשבים וציוד" },
      { value: "תאורה ועיצוב", label: "תאורה ועיצוב" },
      { value: "אלקטרוניקה", label: "אלקטרוניקה" },
      { value: "ציוד היקפי", label: "ציוד היקפי" },
      { value: "מדפסות וסורקים", label: "מדפסות וסורקים" },
      { value: "טלפונים ופקס", label: "טלפונים ופקס" },
      { value: "ציוד הגשה", label: "ציוד הגשה" },
    ],
  },
  {
    value: "תקשורת",
    label: "תקשורת",
    subCategories: [
      { value: "סלולר ואינטרנט", label: "סלולר ואינטרנט" },
      { value: "טלוויזיה וכבלים", label: "טלוויזיה וכבלים" },
      { value: "דומיינים ואחסון", label: "דומיינים ואחסון" },
      { value: "תוכנות תקשורת", label: "תוכנות תקשורת" },
    ],
  },
  {
    value: "תוכנה",
    label: "תוכנה",
    subCategories: [
      { value: "AI/SaaS", label: "AI/SaaS" },
      { value: "תוכנה עסקית", label: "תוכנה עסקית" },
      { value: "שרתים ואחסון", label: "שרתים ואחסון" },
      { value: "אבטחת מידע", label: "אבטחת מידע" },
      { value: "ענן ו-Cloud", label: "ענן ו-Cloud" },
      { value: "רישיונות תוכנה", label: "רישיונות תוכנה" },
    ],
  },
  {
    value: "בריאות",
    label: "בריאות",
    subCategories: [
      { value: "שירותים רפואיים", label: "שירותים רפואיים" },
      { value: "טיפול פסיכולוגי", label: "טיפול פסיכולוגי" },
      { value: "תרופות ובריאות", label: "תרופות ובריאות" },
      { value: "ביטוח בריאות", label: "ביטוח בריאות" },
      { value: "רפואה משלימה", label: "רפואה משלימה" },
      { value: "שיניים", label: "שיניים" },
      { value: "ראייה ואופטיקה", label: "ראייה ואופטיקה" },
    ],
  },
  {
    value: "ביטוח",
    label: "ביטוח",
    subCategories: [
      { value: "ביטוח רכב", label: "ביטוח רכב" },
      { value: "ביטוח דירה/נכס", label: "ביטוח דירה/נכס" },
      { value: "ביטוח חיים", label: "ביטוח חיים" },
      { value: "ביטוח בריאות", label: "ביטוח בריאות" },
      { value: "ביטוח כללי", label: "ביטוח כללי" },
      { value: "ביטוח עסקי", label: "ביטוח עסקי" },
      { value: "ביטוח מקצועי", label: "ביטוח מקצועי" },
    ],
  },
  {
    value: "תרומות",
    label: "תרומות",
    subCategories: [
      { value: "מוסדות תורה", label: "מוסדות תורה" },
      { value: "עמותות וסיוע", label: "עמותות וסיוע" },
      { value: "תרומות כלליות", label: "תרומות כלליות" },
      { value: "צדקה", label: "צדקה" },
    ],
  },
  {
    value: "משכורות ושכר",
    label: "משכורות ושכר",
    subCategories: [
      { value: "שכר עובדים", label: "שכר עובדים" },
      { value: "שכר טרחה", label: "שכר טרחה" },
      { value: "בונוסים", label: "בונוסים" },
      { value: "ימי מחלה", label: "ימי מחלה" },
      { value: "ימי חופשה", label: "ימי חופשה" },
      { value: "פנסיה וגמל", label: "פנסיה וגמל" },
    ],
  },
  {
    value: "מיסים ואגרות",
    label: "מיסים ואגרות",
    subCategories: [
      { value: "מע״מ", label: "מע״מ" },
      { value: "מס הכנסה", label: "מס הכנסה" },
      { value: "ביטוח לאומי", label: "ביטוח לאומי" },
      { value: "אגרות רישוי", label: "אגרות רישוי" },
      { value: "היטלים", label: "היטלים" },
      { value: "קנסות", label: "קנסות" },
    ],
  },
  {
    value: "הלוואות ומימון",
    label: "הלוואות ומימון",
    subCategories: [
      { value: "החזר הלוואה", label: "החזר הלוואה" },
      { value: "ריבית", label: "ריבית" },
      { value: "עמלות בנק", label: "עמלות בנק" },
      { value: "מימון ספקים", label: "מימון ספקים" },
      { value: "ליסינג תפעולי", label: "ליסינג תפעולי" },
    ],
  },
  {
    value: "נסיעות ולינה",
    label: "נסיעות ולינה",
    subCategories: [
      { value: "טיסות", label: "טיסות" },
      { value: "מלונות", label: "מלונות" },
      { value: "רכבות ואוטובוסים", label: "רכבות ואוטובוסים" },
      { value: "השכרת רכב", label: "השכרת רכב" },
      { value: "דמי נסיעה", label: "דמי נסיעה" },
      { value: "ויזות ודרכונים", label: "ויזות ודרכונים" },
    ],
  },
  {
    value: "הדרכה והשתלמויות",
    label: "הדרכה והשתלמויות",
    subCategories: [
      { value: "קורסים", label: "קורסים" },
      { value: "סדנאות", label: "סדנאות" },
      { value: "כנסים", label: "כנסים" },
      { value: "ספרים מקצועיים", label: "ספרים מקצועיים" },
      { value: "הסמכות", label: "הסמכות" },
    ],
  },
  {
    value: "פרויקטים",
    label: "פרויקטים",
    subCategories: [
      { value: "קבלני משנה", label: "קבלני משנה" },
      { value: "יזמות", label: "יזמות" },
      { value: "פיתוח", label: "פיתוח" },
      { value: "הקמה", label: "הקמה" },
      { value: "תכנון", label: "תכנון" },
    ],
  },
  {
    value: "אחר",
    label: "אחר",
    subCategories: [
      { value: "שונות", label: "שונות" },
      { value: "לא מסווג", label: "לא מסווג" },
      { value: "דורש בדיקה", label: "דורש בדיקה" },
    ],
  },
];

/** תתי-הקטגוריות של קטגוריה נתונה */
export function getSubCategories(categoryValue: string): SubCategoryOption[] {
  const category = CATEGORIES.find((c) => c.value === categoryValue);
  return category?.subCategories || [];
}

/** כל ערכי הקטגוריות */
export function getAllCategoryValues(): string[] {
  return CATEGORIES.map((c) => c.value);
}

/** כל ערכי תתי-הקטגוריות בכל הקטגוריות */
export function getAllSubCategoryValues(): string[] {
  return CATEGORIES.flatMap((c) => c.subCategories.map((sc) => sc.value));
}
