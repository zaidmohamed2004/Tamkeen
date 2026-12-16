import { randomBytes, randomUUID } from 'node:crypto';
// 24-hex ids look like MongoDB ObjectIds but work the same in both stores.
export const newId = () => randomBytes(12).toString('hex');
export const newEventId = () => randomUUID();
export const now = () => new Date().toISOString();
export const month = (d = new Date()) => d.toISOString().slice(0, 7);
// Plain local time for messages people read, for example "16 Dec 2026, 16:45".
export const cairoTime = (iso) => new Date(iso).toLocaleString('en-GB', { timeZone: 'Africa/Cairo', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
