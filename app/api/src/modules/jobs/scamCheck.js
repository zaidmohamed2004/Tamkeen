// Scam checks at publish time (ADR-010). The phrase list is data in fee_phrases, so new
// scam wording can be added without a redeploy. Patterns catch amounts next to a fee word.
const AMOUNT_FEE = /\b\d[\d,.]*\s*(egp|le|l\.e\.|pounds?|جنيه)\s+(\w+\s+){0,2}(fees?|deposit|payment)\b/i;
const FEE_AMOUNT = /\b(fees?|deposit)\s+(of\s+)?\d[\d,.]*\s*(egp|le|pounds?|جنيه)\b/i;
const WHATSAPP_PAY = /(whats\s?app|واتساب).{0,40}(transfer|pay|vodafone cash|instapay|تحويل)/i;

export function findFeeText(text, phrases) {
  const t = String(text || '');
  for (const re of [AMOUNT_FEE, FEE_AMOUNT, WHATSAPP_PAY]) {
    const m = t.match(re);
    if (m) return m[0].trim();
  }
  const lower = t.toLowerCase();
  const hit = phrases.find((p) => lower.includes(p.toLowerCase()));
  return hit || null;
}

export const DEFAULT_FEE_PHRASES = ['training fee', 'registration fee', 'application fee', 'pay to apply', 'processing fee', 'security deposit', 'رسوم تدريب', 'رسوم تسجيل', 'رسوم التقديم'];
