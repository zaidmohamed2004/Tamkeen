// Mail adapters behind one send() interface (ADR-004). The Notifications Module never knows which one runs.
export function createLogMailer(log = console.log) {
  const sent = [];
  return { kind: 'log', sent, async send(msg) { sent.push(msg); log('info', `mail to ${msg.to}: ${msg.subject}`); } };
}

// Brevo transactional email over HTTPS (Render Free blocks SMTP ports).
export function createBrevoMailer(apiKey, from = { name: 'Daleelna Careers', email: 'no-reply@daleelna.example' }) {
  return {
    kind: 'brevo',
    async send({ to, subject, text }) {
      const r = await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: { 'api-key': apiKey, 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify({ sender: from, to: [{ email: to }], subject, textContent: text }),
        signal: AbortSignal.timeout(10_000),
      });
      if (!r.ok) {
        const err = new Error(`Brevo replied ${r.status}`);
        err.status = r.status;
        throw err;
      }
    },
  };
}

// Mailpit stand-in for local runs (docker compose). Uses Mailpit's HTTP send API.
export function createMailpitMailer(baseUrl) {
  return {
    kind: 'mailpit',
    async send({ to, subject, text }) {
      const r = await fetch(`${baseUrl}/api/v1/send`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ From: { Email: 'no-reply@daleelna.example', Name: 'Daleelna Careers' }, To: [{ Email: to }], Subject: subject, Text: text }),
        signal: AbortSignal.timeout(10_000),
      });
      if (!r.ok) {
        const err = new Error(`Mailpit replied ${r.status}`);
        err.status = r.status;
        throw err;
      }
    },
  };
}
