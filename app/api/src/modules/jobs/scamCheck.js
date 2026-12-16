// Scam checks at publish time (ADR-010). The phrase list is data in fee_phrases, so new
// scam wording can be added without a redeploy. Patterns catch amounts next to a fee word.
import { normalizeText } from './normalize.js';

const AMOUNT_FEE = /\b\d[\d,.]*\s*(egp|le|l\.e\.|pounds?|جنيه)\s+(\S+\s+){0,2}(fees?|deposit|payment|رسوم|مصاريف)(?=\s|$|[.,،])/i;
const FEE_AMOUNT = /(?:^|[\s.,،])(fees?|deposit|رسوم|مصاريف)\s+(of\s+)?\d[\d,.]*\s*(egp|le|pounds?|جنيه)/i;
const WHATSAPP_PAY = /(whats\s?app|واتساب).{0,40}(transfer|pay|vodafone cash|instapay|تحويل)/i;

function stripAl(s) {
  return s.split(' ').map((w) => (w.startsWith('ال') && w.slice(2).length > 3 ? w.slice(2) : w)).join(' ');
}

export function findFeeText(text, phrases) {
  const t = String(text || '');
  const norm = normalizeText(t);
  for (const re of [AMOUNT_FEE, FEE_AMOUNT, WHATSAPP_PAY]) {
    const m = t.match(re) || norm.match(re);
    if (m) return m[0].trim();
  }
  const normAl = stripAl(norm);
  const hit = phrases.find((p) => {
    const np = stripAl(normalizeText(p));
    return np && normAl.includes(np);
  });
  return hit || null;
}

export const DEFAULT_FEE_PHRASES = ['training fee', 'registration fee', 'application fee', 'pay to apply', 'processing fee', 'security deposit', 'رسوم تدريب', 'رسوم تسجيل', 'رسوم التقديم'];
