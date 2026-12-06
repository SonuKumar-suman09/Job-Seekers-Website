const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const nodemailer = require('nodemailer');
const platformDb = require('./platformDb');
const pgPool = require('./pgPool');

const WEBSITE_NAME = 'CareerHub';
const EMAIL_SUBJECT = "Welcome aboard! We'd love to hear from you ❤️";
const DEFAULT_DELAY_HOURS = 48; // 48-72 hours window
const MAX_RETRIES = 3;
const POLL_INTERVAL_MS = 5 * 60 * 1000; // Every 5 minutes
const LOCK_TIMEOUT_MS = 10 * 60 * 1000; // Recover stale processing locks after 10 minutes

let schedulerTimer = null;
let schemaEnsured = false;
let isProcessing = false;

function getSecret(fallbackSecret) {
  return String(process.env.SESSION_SECRET || fallbackSecret || 'careerhub-dev-feedback-secret').trim();
}

function getAppBaseUrl() {
  return String(process.env.APP_URL || `http://localhost:${process.env.PORT || 8000}`).replace(/\/$/, '');
}

function getDelayMs() {
  const raw = Number(process.env.WELCOME_EMAIL_DELAY_HOURS || DEFAULT_DELAY_HOURS);
  const hours = Number.isFinite(raw) ? Math.min(72, Math.max(48, raw)) : DEFAULT_DELAY_HOURS;
  return hours * 60 * 60 * 1000;
}

function createFeedbackToken({ userId, emailId, secret }, ttlSeconds = 30 * 24 * 3600) {
  const payload = Buffer.from(
    JSON.stringify({
      uid: String(userId),
      eid: String(emailId || ''),
      exp: Math.floor(Date.now() / 1000) + ttlSeconds
    }),
    'utf8'
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', getSecret(secret)).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifyFeedbackToken(token, secret) {
  if (!token || !String(token).includes('.')) return null;
  const [payloadB64, sig] = String(token).split('.');
  if (!payloadB64 || !sig) return null;
  const expected = crypto.createHmac('sha256', getSecret(secret)).update(payloadB64).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
    if (!parsed.uid || !parsed.exp || parsed.exp < Math.floor(Date.now() / 1000)) return null;
    return parsed;
  } catch {
    return null;
  }
}

function escapeHtml(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildWelcomeEmailContent({ userName, feedbackUrl }) {
  const safeName = escapeHtml(userName || 'there');
  const safeUrl = escapeHtml(feedbackUrl);
  const safeSite = escapeHtml(WEBSITE_NAME);

  const text = [
    `Hi ${userName || 'there'},`,
    '',
    `We hope you're having a wonderful experience with our platform!`,
    '',
    `It's been a couple of days since you joined us, and we just wanted to take a moment to say THANK YOU for being part of our journey.`,
    '',
    `We're continuously working to make our platform better, and your experience matters a lot to us.`,
    '',
    `We would genuinely love to know:`,
    `- How has your experience been so far?`,
    `- Is there anything you particularly liked?`,
    `- Is there anything we could improve?`,
    '',
    `Your feedback helps us build something better for everyone.`,
    '',
    `Share your feedback: ${feedbackUrl}`,
    '',
    `Thank you for trusting us and being part of our community.`,
    '',
    `Warm regards,`,
    `The Developer Team`,
    `${WEBSITE_NAME}`,
    '',
    `P.S. If you need any help, simply reply to this email. We'd be happy to help!`
  ].join('\n');

  const html = `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1.0"></head>
<body style="margin:0;padding:0;background-color:#0B152A;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#F8FAFC;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#0B152A;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background-color:#101B33;border:1px solid #263653;border-radius:16px;overflow:hidden;">
          <tr>
            <td style="padding:28px 32px;background:linear-gradient(135deg,#2563EB,#06B6D4);">
              <h1 style="margin:0;font-size:22px;line-height:1.3;color:#FFFFFF;font-weight:800;">${safeSite}</h1>
              <p style="margin:6px 0 0;font-size:13px;color:#E0F2FE;">Thank you for joining our community</p>
            </td>
          </tr>
          <tr>
            <td style="padding:32px;font-size:15px;line-height:1.65;color:#E2E8F0;">
              <p style="margin:0 0 16px;">Hi <strong style="color:#FFFFFF;">${safeName}</strong>,</p>
              <p style="margin:0 0 16px;">We hope you're having a wonderful experience with our platform!</p>
              <p style="margin:0 0 16px;">It's been a couple of days since you joined us, and we just wanted to take a moment to say <strong>THANK YOU</strong> for being part of our journey.</p>
              <p style="margin:0 0 16px;">We're continuously working to make our platform better, and your experience matters a lot to us.</p>
              <p style="margin:0 0 10px;font-weight:700;color:#FFFFFF;">We would genuinely love to know:</p>
              <ul style="margin:0 0 20px;padding-left:20px;color:#CBD5E1;">
                <li style="margin-bottom:6px;">How has your experience been so far?</li>
                <li style="margin-bottom:6px;">Is there anything you particularly liked?</li>
                <li>Is there anything we could improve?</li>
              </ul>
              <p style="margin:0 0 24px;">Your feedback helps us build something better for everyone.</p>
              <table role="presentation" cellspacing="0" cellpadding="0" style="margin:0 0 24px;">
                <tr>
                  <td style="border-radius:12px;background-color:#3978F6;">
                    <a href="${safeUrl}" target="_blank" style="display:inline-block;padding:14px 26px;font-size:14px;font-weight:700;color:#FFFFFF;text-decoration:none;border-radius:12px;">Share Your Feedback →</a>
                  </td>
                </tr>
              </table>
              <p style="margin:0 0 20px;">Thank you for trusting us and being part of our community.</p>
              <p style="margin:0 0 4px;">Warm regards,</p>
              <p style="margin:0 0 20px;font-weight:700;color:#FFFFFF;">The Developer Team<br><span style="color:#93C5FD;font-weight:600;">${safeSite}</span></p>
              <hr style="border:none;border-top:1px solid #263653;margin:20px 0;">
              <p style="margin:0;font-size:13px;color:#94A3B8;"><em>P.S. If you need any help, simply reply to this email. We'd be happy to help!</em></p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  return { subject: EMAIL_SUBJECT, text, html };
}

async function ensurePgSchema() {
  if (schemaEnsured || !pgPool.isConfigured()) return;
  try {
    const sqlPath = path.join(__dirname, '..', 'migrations', '005_welcome_email_feedback.sql');
    if (fs.existsSync(sqlPath)) {
      const sql = fs.readFileSync(sqlPath, 'utf8');
      await pgPool.query(sql);
      schemaEnsured = true;
    }
  } catch (err) {
    console.warn('[EmailScheduler] Could not auto-ensure PostgreSQL schema:', err.message);
  }
}

function logActivityMemory(db, scheduledEmailId, event, details = '') {
  db.emailActivityLogs = db.emailActivityLogs || [];
  db.emailActivityLogs.unshift({
    id: platformDb.uid('elog'),
    scheduled_email_id: scheduledEmailId,
    event,
    details: String(details || ''),
    created_at: new Date().toISOString()
  });
  if (db.emailActivityLogs.length > 500) {
    db.emailActivityLogs.length = 500;
  }
}

async function logActivityPg(scheduledEmailId, event, details = '') {
  if (!pgPool.isConfigured()) return;
  try {
    await ensurePgSchema();
    await pgPool.query(
      'INSERT INTO email_activity_logs (id, scheduled_email_id, event, details, created_at) VALUES ($1,$2,$3,$4,NOW())',
      [platformDb.uid('elog'), scheduledEmailId, event, String(details || '')]
    );
  } catch {}
}

/**
 * Schedule a welcome & feedback email 48-72h after new user registration.
 * Strictly idempotent per user_id and recipient_email.
 */
async function scheduleWelcomeEmail(user, { delayMs } = {}) {
  if (!user || !user.id || !user.email) return null;
  const normEmail = String(user.email).trim().toLowerCase();
  const db = platformDb.getDb();
  db.scheduledEmails = db.scheduledEmails || [];

  // Prevent duplicate welcome emails for the same user or email address
  const existing = db.scheduledEmails.find(
    (e) => e.user_id === user.id || String(e.recipient_email || '').toLowerCase() === normEmail
  );
  if (existing) {
    return existing;
  }

  const now = new Date();
  const effectiveDelay = Number.isFinite(delayMs) ? delayMs : getDelayMs();
  const scheduledAt = new Date(now.getTime() + effectiveDelay).toISOString();
  const record = {
    id: platformDb.uid('wmail'),
    user_id: String(user.id),
    recipient_email: normEmail,
    recipient_name: String(user.name || normEmail.split('@')[0]),
    email_type: 'welcome_feedback',
    status: 'pending',
    scheduled_at: scheduledAt,
    sent_at: null,
    locked_at: null,
    retry_count: 0,
    max_retries: MAX_RETRIES,
    last_error: '',
    created_at: now.toISOString(),
    updated_at: now.toISOString()
  };

  if (pgPool.isConfigured()) {
    try {
      await ensurePgSchema();
      const inserted = await pgPool.query(
        `INSERT INTO scheduled_emails (id, user_id, recipient_email, recipient_name, email_type, status, scheduled_at, retry_count, max_retries, last_error, created_at, updated_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,0,$8,'',NOW(),NOW())
         ON CONFLICT (user_id) DO NOTHING
         RETURNING *`,
        [record.id, record.user_id, record.recipient_email, record.recipient_name, record.email_type, record.status, record.scheduled_at, MAX_RETRIES]
      );
      if (inserted.rows.length === 0) {
        return null;
      }
      await logActivityPg(record.id, 'scheduled', `Scheduled for ${record.scheduled_at}`);
    } catch (err) {
      console.warn('[EmailScheduler] PG insert warning:', err.message);
    }
  }

  db.scheduledEmails.unshift(record);
  logActivityMemory(db, record.id, 'scheduled', `Scheduled for ${record.scheduled_at}`);
  platformDb.saveDb();
  console.log(`[EmailScheduler] Scheduled welcome email ${record.id} for ${record.recipient_email} at ${record.scheduled_at}`);
  return record;
}

function createSmtpTransporter() {
  const host = String(process.env.SMTP_HOST || '').trim();
  const user = String(process.env.SMTP_USER || '').trim();
  const pass = String(process.env.SMTP_PASS || '').trim();
  if (!host || !user || !pass) return null;
  const port = Number(process.env.SMTP_PORT || 587);
  return nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: { user, pass }
  });
}

async function deliverEmailRecord(record) {
  const token = createFeedbackToken({ userId: record.user_id, emailId: record.id });
  const feedbackUrl = `${getAppBaseUrl()}/feedback.html?token=${encodeURIComponent(token)}`;
  const { subject, text, html } = buildWelcomeEmailContent({
    userName: record.recipient_name,
    feedbackUrl
  });

  const transporter = createSmtpTransporter();
  if (!transporter) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('SMTP credentials (SMTP_HOST, SMTP_USER, SMTP_PASS) are not configured.');
    }
    // Development / Sandbox fallback: log cleanly without exposing secrets
    console.log(`[EmailScheduler][Sandbox] Simulated delivery to ${record.recipient_email} | Feedback URL ready`);
    return { sandbox: true, messageId: `sandbox_${record.id}` };
  }

  const from = String(process.env.SMTP_FROM || process.env.SMTP_USER || 'no-reply@careerhub.in').trim();
  const info = await transporter.sendMail({
    from: `"${WEBSITE_NAME} Team" <${from}>`,
    to: record.recipient_email,
    subject,
    text,
    html
  });
  return { sandbox: false, messageId: info.messageId || '' };
}

/**
 * Process due pending emails using DB/memory locking, retries with exponential backoff, and idempotency.
 */
async function processDueEmails() {
  if (isProcessing) return { skipped: true };
  isProcessing = true;
  const summary = { processed: 0, sent: 0, retried: 0, failed: 0 };

  try {
    const nowMs = Date.now();
    const db = platformDb.getDb();
    db.scheduledEmails = db.scheduledEmails || [];

    // Recover stale processing locks (e.g., after unexpected crash/restart)
    db.scheduledEmails.forEach((item) => {
      if (item.status === 'processing' && item.locked_at) {
        if (nowMs - new Date(item.locked_at).getTime() > LOCK_TIMEOUT_MS) {
          item.status = 'pending';
          item.locked_at = null;
        }
      }
    });

    let dueItems = [];
    if (pgPool.isConfigured()) {
      await ensurePgSchema();
      // Atomic claim with FOR UPDATE SKIP LOCKED
      dueItems = await pgPool.withTransaction(async (client) => {
        await client.query(
          `UPDATE scheduled_emails SET status = 'pending', locked_at = NULL
           WHERE status = 'processing' AND locked_at < NOW() - INTERVAL '10 minutes'`
        );
        const claimed = await client.query(
          `UPDATE scheduled_emails
           SET status = 'processing', locked_at = NOW(), updated_at = NOW()
           WHERE id IN (
             SELECT id FROM scheduled_emails
             WHERE status = 'pending' AND scheduled_at <= NOW()
             ORDER BY scheduled_at ASC
             LIMIT 25
             FOR UPDATE SKIP LOCKED
           )
           RETURNING *`
        );
        return claimed.rows;
      });
    } else {
      dueItems = db.scheduledEmails.filter(
        (item) => item.status === 'pending' && new Date(item.scheduled_at).getTime() <= nowMs
      ).slice(0, 25);
      dueItems.forEach((item) => {
        item.status = 'processing';
        item.locked_at = new Date().toISOString();
      });
      if (dueItems.length) platformDb.saveDb();
    }

    for (const row of dueItems) {
      summary.processed += 1;
      const memItem = db.scheduledEmails.find((e) => e.id === row.id);
      try {
        const delivery = await deliverEmailRecord(row);
        const sentAt = new Date().toISOString();
        if (pgPool.isConfigured()) {
          await pgPool.query(
            `UPDATE scheduled_emails SET status = 'sent', sent_at = NOW(), locked_at = NULL, last_error = '', updated_at = NOW() WHERE id = $1`,
            [row.id]
          );
          await logActivityPg(row.id, 'sent', delivery.sandbox ? 'Sandbox delivery (SMTP not set)' : `SMTP sent (${delivery.messageId})`);
        }
        if (memItem) {
          memItem.status = 'sent';
          memItem.sent_at = sentAt;
          memItem.locked_at = null;
          memItem.last_error = '';
          memItem.updated_at = sentAt;
          logActivityMemory(db, row.id, 'sent', delivery.sandbox ? 'Sandbox delivery (SMTP not set)' : `SMTP sent (${delivery.messageId})`);
        }
        summary.sent += 1;
      } catch (err) {
        const nextRetry = Number(row.retry_count || 0) + 1;
        const maxRetries = Number(row.max_retries || MAX_RETRIES);
        const errMsg = String(err.message || 'Email delivery failed').slice(0, 500);

        if (nextRetry < maxRetries) {
          const backoffMs = Math.pow(2, nextRetry) * 15 * 60 * 1000; // 30m, 60m...
          const nextAttempt = new Date(Date.now() + backoffMs).toISOString();
          if (pgPool.isConfigured()) {
            await pgPool.query(
              `UPDATE scheduled_emails SET status = 'pending', retry_count = $2, scheduled_at = $3, locked_at = NULL, last_error = $4, updated_at = NOW() WHERE id = $1`,
              [row.id, nextRetry, nextAttempt, errMsg]
            );
            await logActivityPg(row.id, 'retry_scheduled', `Attempt ${nextRetry}/${maxRetries}: ${errMsg}`);
          }
          if (memItem) {
            memItem.status = 'pending';
            memItem.retry_count = nextRetry;
            memItem.scheduled_at = nextAttempt;
            memItem.locked_at = null;
            memItem.last_error = errMsg;
            memItem.updated_at = new Date().toISOString();
            logActivityMemory(db, row.id, 'retry_scheduled', `Attempt ${nextRetry}/${maxRetries}: ${errMsg}`);
          }
          summary.retried += 1;
        } else {
          if (pgPool.isConfigured()) {
            await pgPool.query(
              `UPDATE scheduled_emails SET status = 'failed', retry_count = $2, locked_at = NULL, last_error = $3, updated_at = NOW() WHERE id = $1`,
              [row.id, nextRetry, errMsg]
            );
            await logActivityPg(row.id, 'failed', errMsg);
          }
          if (memItem) {
            memItem.status = 'failed';
            memItem.retry_count = nextRetry;
            memItem.locked_at = null;
            memItem.last_error = errMsg;
            memItem.updated_at = new Date().toISOString();
            logActivityMemory(db, row.id, 'failed', errMsg);
          }
          summary.failed += 1;
        }
      }
    }

    if (dueItems.length) {
      platformDb.saveDb();
    }
  } finally {
    isProcessing = false;
  }

  return summary;
}

async function cancelScheduledEmail(emailId) {
  const db = platformDb.getDb();
  const memItem = (db.scheduledEmails || []).find((e) => e.id === emailId);
  if (pgPool.isConfigured()) {
    await ensurePgSchema();
    const res = await pgPool.query(
      `UPDATE scheduled_emails SET status = 'cancelled', locked_at = NULL, updated_at = NOW() WHERE id = $1 AND status IN ('pending','failed') RETURNING *`,
      [emailId]
    );
    if (res.rows.length) {
      await logActivityPg(emailId, 'cancelled', 'Cancelled by administrator');
    }
  }
  if (memItem && (memItem.status === 'pending' || memItem.status === 'failed')) {
    memItem.status = 'cancelled';
    memItem.locked_at = null;
    memItem.updated_at = new Date().toISOString();
    logActivityMemory(db, emailId, 'cancelled', 'Cancelled by administrator');
    platformDb.saveDb();
    return memItem;
  }
  return memItem || null;
}

async function submitFeedback({ token, rating, liked = '', improvement = '', comment = '' }) {
  const verified = verifyFeedbackToken(token);
  if (!verified) {
    throw new Error('This feedback link is invalid or has expired.');
  }
  const numRating = Number(rating);
  if (!Number.isInteger(numRating) || numRating < 1 || numRating > 5) {
    throw new Error('Please select a rating between 1 and 5 stars.');
  }

  const db = platformDb.getDb();
  db.userFeedback = db.userFeedback || [];
  const rec = {
    id: platformDb.uid('fb'),
    user_id: String(verified.uid),
    scheduled_email_id: String(verified.eid || ''),
    rating: numRating,
    liked: String(liked || '').trim().slice(0, 1000),
    improvement: String(improvement || '').trim().slice(0, 1000),
    comment: String(comment || '').trim().slice(0, 2000),
    created_at: new Date().toISOString()
  };

  if (pgPool.isConfigured()) {
    await ensurePgSchema();
    await pgPool.query(
      `INSERT INTO user_feedback (id, user_id, scheduled_email_id, rating, liked, improvement, comment, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,NOW())`,
      [rec.id, rec.user_id, rec.scheduled_email_id, rec.rating, rec.liked, rec.improvement, rec.comment]
    );
    if (rec.scheduled_email_id) {
      await logActivityPg(rec.scheduled_email_id, 'feedback_submitted', `Rating: ${rec.rating}/5`);
    }
  }

  db.userFeedback.unshift(rec);
  if (rec.scheduled_email_id) {
    logActivityMemory(db, rec.scheduled_email_id, 'feedback_submitted', `Rating: ${rec.rating}/5`);
  }
  platformDb.saveDb();
  return rec;
}

async function getAdminOverview() {
  const db = platformDb.getDb();
  let emails = db.scheduledEmails || [];
  let feedback = db.userFeedback || [];
  let logs = db.emailActivityLogs || [];

  if (pgPool.isConfigured()) {
    try {
      await ensurePgSchema();
      const [emRes, fbRes, lgRes] = await Promise.all([
        pgPool.query('SELECT * FROM scheduled_emails ORDER BY created_at DESC LIMIT 200'),
        pgPool.query('SELECT f.*, u.name AS user_name, u.email AS user_email FROM user_feedback f LEFT JOIN users u ON u.id = f.user_id ORDER BY f.created_at DESC LIMIT 100'),
        pgPool.query('SELECT * FROM email_activity_logs ORDER BY created_at DESC LIMIT 100')
      ]);
      emails = emRes.rows;
      feedback = fbRes.rows;
      logs = lgRes.rows;
    } catch (err) {
      console.warn('[EmailScheduler] Falling back to memory for admin overview:', err.message);
    }
  } else {
    feedback = feedback.map((f) => {
      const u = platformDb.findUserById(f.user_id);
      return { ...f, user_name: u?.name || 'User', user_email: u?.email || '' };
    });
  }

  const stats = {
    total: emails.length,
    pending: emails.filter((e) => e.status === 'pending').length,
    processing: emails.filter((e) => e.status === 'processing').length,
    sent: emails.filter((e) => e.status === 'sent').length,
    failed: emails.filter((e) => e.status === 'failed').length,
    cancelled: emails.filter((e) => e.status === 'cancelled').length,
    feedbackCount: feedback.length,
    avgRating: feedback.length
      ? Number((feedback.reduce((acc, f) => acc + Number(f.rating || 0), 0) / feedback.length).toFixed(2))
      : 0
  };

  return { stats, emails, feedback, logs };
}

function startScheduler() {
  if (schedulerTimer) return;
  // Initial check shortly after startup so missed/overdue jobs recover immediately
  const bootTimer = setTimeout(() => {
    processDueEmails().catch((err) => console.error('[EmailScheduler] Boot run error:', err.message));
  }, 5000);
  if (typeof bootTimer.unref === 'function') bootTimer.unref();

  schedulerTimer = setInterval(() => {
    processDueEmails().catch((err) => console.error('[EmailScheduler] Periodic run error:', err.message));
  }, POLL_INTERVAL_MS);
  if (typeof schedulerTimer.unref === 'function') schedulerTimer.unref();
  console.log('[EmailScheduler] Background worker started (interval: 5m, welcome delay: 48-72h)');
}

function stopScheduler() {
  if (schedulerTimer) {
    clearInterval(schedulerTimer);
    schedulerTimer = null;
  }
}

module.exports = {
  EMAIL_SUBJECT,
  scheduleWelcomeEmail,
  processDueEmails,
  cancelScheduledEmail,
  createFeedbackToken,
  verifyFeedbackToken,
  submitFeedback,
  getAdminOverview,
  startScheduler,
  stopScheduler
};
