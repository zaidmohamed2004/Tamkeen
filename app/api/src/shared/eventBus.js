// Event Bus: in-process publish-subscribe (broker topology, Lecture 6).
// Modules publish after their transaction commits. Delivery is at least once,
// so every handler must ignore event ids it already handled.
import { newEventId, now } from './ids.js';

export function createEventBus(log = () => {}) {
  const handlers = new Map();
  const seen = new Map(); // handlerName -> Set(eventId)
  return {
    subscribe(type, name, fn) {
      if (!handlers.has(type)) handlers.set(type, []);
      handlers.get(type).push({ name, fn });
    },
    envelope(type, producer, data, version = 1) {
      return { id: newEventId(), type, version, occurredAt: now(), producer, data };
    },
    async publish(event) {
      const list = [...(handlers.get(event.type) || []), ...(handlers.get('*') || [])];
      for (const { name, fn } of list) {
        const done = seen.get(name) || new Set();
        if (done.has(event.id)) continue;
        try {
          await fn(event);
          done.add(event.id);
          seen.set(name, done);
        } catch (e) {
          log('error', `handler ${name} failed for ${event.type}: ${e.message}`);
        }
      }
    },
  };
}
