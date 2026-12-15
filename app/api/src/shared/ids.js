import { randomBytes, randomUUID } from 'node:crypto';
// 24-hex ids look like MongoDB ObjectIds but work the same in both stores.
export const newId = () => randomBytes(12).toString('hex');
export const newEventId = () => randomUUID();
export const now = () => new Date().toISOString();
export const month = (d = new Date()) => d.toISOString().slice(0, 7);
