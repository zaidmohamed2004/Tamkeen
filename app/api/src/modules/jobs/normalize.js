// Normalize Arabic and English text for scam checks and job search (M4 risk R4).
const ARABIC_DIGITS = { '٠': '0', '١': '1', '٢': '2', '٣': '3', '٤': '4', '٥': '5', '٦': '6', '٧': '7', '٨': '8', '٩': '9' };

export function normalizeText(text) {
  return String(text || '')
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '') // tashkeel and tatweel
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[٠-٩]/g, (d) => ARABIC_DIGITS[d])
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}
