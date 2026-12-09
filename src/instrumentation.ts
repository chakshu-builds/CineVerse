// Durable email delivery is driven by committed PostgreSQL outbox records,
// Next.js post-response `after()` fast-path, and Vercel Cron (/api/cron/email-outbox).
// No persistent setInterval worker is started here so serverless restarts/terminations stay safe.
export async function register() {
  // Intentionally empty.
}
