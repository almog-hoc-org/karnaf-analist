/**
 * Email notification framework.
 *
 * Provider: Resend (free tier: 3,000 emails/month).
 * Setup:
 *   1. Create a free account at https://resend.com
 *   2. Get an API key
 *   3. Add to .env.local:
 *        RESEND_API_KEY=re_xxxxxxxxxxxxxxxxx
 *        NOTIFY_TO_EMAIL=your@email.com
 *        NOTIFY_FROM_EMAIL=notifications@yourdomain.com  (must be verified in Resend)
 *
 * Without env vars, this module logs to console and skips sending — safe to run anywhere.
 *
 * SYSTEM MAIL IS OFF unless KARNAF_OPERATOR_EMAILS=1 (operator's decision,
 * 12/2026): new-report notices, the weekly operator report and — in
 * scripts/alert.sh — failure alerts go to the log instead of the inbox.
 * Visitors' feedback (sendFeedbackNotification) and the users' weekly digest
 * are not system mail and are not affected.
 */

export interface ReportNotification {
  title: string;             // Hebrew title of the new report
  source: string;            // Source name (e.g., "הלשכה המרכזית לסטטיסטיקה")
  url: string;               // Direct link to the report
  publishedAt: string;       // ISO date of publication
  summary?: string;          // 1-2 sentence summary
  systemUrl?: string;        // Link to the system showing imported data
}

interface NotifyConfig {
  apiKey: string | null;
  toEmail: string | null;
  fromEmail: string;
  enabled: boolean;
}

function loadConfig(): NotifyConfig {
  const apiKey = process.env.RESEND_API_KEY || null;
  const toEmail = process.env.NOTIFY_TO_EMAIL || null;
  const fromEmail = process.env.NOTIFY_FROM_EMAIL || "noreply@example.com";
  return {
    apiKey,
    toEmail,
    fromEmail,
    enabled: Boolean(apiKey && toEmail),
  };
}

export const OPERATOR_EMAILS_OFF = "system emails are off (KARNAF_OPERATOR_EMAILS is not 1)";

/** Whether the site may email the operator about itself — off by default. */
export function operatorEmailsOn(): boolean {
  return process.env.KARNAF_OPERATOR_EMAILS === "1";
}

function htmlEscape(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[c]!);
}

function buildHtml(n: ReportNotification): string {
  return `
<!DOCTYPE html>
<html dir="rtl" lang="he">
<head>
<meta charset="utf-8" />
<style>
  body { font-family: -apple-system, BlinkMacSystemFont, 'Heebo', sans-serif; background: #f6f7fb; padding: 24px; }
  .card { max-width: 600px; margin: 0 auto; background: white; border-radius: 16px; padding: 32px; box-shadow: 0 4px 20px rgba(0,0,0,0.06); }
  h1 { color: #0f172a; font-size: 22px; margin: 0 0 8px; }
  .badge { display: inline-block; background: #ecfeff; color: #0e7490; padding: 4px 10px; border-radius: 999px; font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; }
  p { color: #475569; line-height: 1.6; margin: 12px 0; }
  .meta { color: #94a3b8; font-size: 12px; margin: 16px 0; }
  .btn { display: inline-block; background: #0891b2; color: white !important; padding: 10px 20px; border-radius: 8px; text-decoration: none; font-weight: 600; margin: 4px 6px 4px 0; }
  .btn-secondary { background: white; color: #0891b2 !important; border: 1px solid #0891b2; }
  hr { border: none; border-top: 1px solid #e2e8f0; margin: 24px 0; }
  .footer { color: #94a3b8; font-size: 11px; text-align: center; }
</style>
</head>
<body>
  <div class="card">
    <span class="badge">📢 דוח חדש זוהה</span>
    <h1>${htmlEscape(n.title)}</h1>
    <p class="meta">
      <strong>מקור:</strong> ${htmlEscape(n.source)}<br/>
      <strong>פורסם:</strong> ${htmlEscape(n.publishedAt)}
    </p>
    ${n.summary ? `<p>${htmlEscape(n.summary)}</p>` : ""}
    <hr/>
    <div>
      <a href="${htmlEscape(n.url)}" class="btn">📄 צפה בדוח המקורי</a>
      ${n.systemUrl ? `<a href="${htmlEscape(n.systemUrl)}" class="btn btn-secondary">🔗 פתח במערכת</a>` : ""}
    </div>
    <hr/>
    <p class="footer">מערכת מחקר נדל"ן ישראל · נשלח אוטומטית ע"י סקריפט ניטור</p>
  </div>
</body>
</html>
`;
}

/**
 * Send a notification email. If RESEND_API_KEY isn't set, logs to console.
 * Returns true if sent successfully or logged (always returns truthy unless an actual API error).
 */
export async function sendReportNotification(n: ReportNotification): Promise<{
  sent: boolean;
  reason?: string;
}> {
  const cfg = loadConfig();

  if (!operatorEmailsOn()) {
    console.log(`📧 [NOTIFY:off] ${n.title} — ${n.source} — ${n.url}`);
    return { sent: false, reason: OPERATOR_EMAILS_OFF };
  }
  if (!cfg.enabled) {
    console.log("📧 [NOTIFY:console] New report detected — RESEND_API_KEY not configured.");
    console.log(`     Title: ${n.title}`);
    console.log(`     Source: ${n.source}`);
    console.log(`     URL: ${n.url}`);
    if (n.systemUrl) console.log(`     System: ${n.systemUrl}`);
    return { sent: false, reason: "RESEND_API_KEY or NOTIFY_TO_EMAIL not set in env" };
  }

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${cfg.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: cfg.fromEmail,
        to: cfg.toEmail,
        subject: `📢 דוח חדש: ${n.title}`,
        html: buildHtml(n),
      }),
    });

    if (!res.ok) {
      const errText = await res.text();
      console.error(`📧 [NOTIFY:error] Resend API ${res.status}: ${errText}`);
      return { sent: false, reason: `Resend API error: ${res.status}` };
    }

    console.log(`📧 [NOTIFY:sent] "${n.title}" → ${cfg.toEmail}`);
    return { sent: true };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error(`📧 [NOTIFY:exception] ${msg}`);
    return { sent: false, reason: msg };
  }
}

export function isNotifyConfigured(): boolean {
  return operatorEmailsOn() && loadConfig().enabled;
}

/**
 * Any operator email (the weekly ops report, alerts) — same config and the same
 * console fallback as the two specialised senders above.
 */
export async function sendOperatorEmail(subject: string, html: string, text: string): Promise<{ sent: boolean; reason?: string }> {
  const cfg = loadConfig();
  if (!operatorEmailsOn()) {
    console.log(`📧 [NOTIFY:off] ${subject}\n${text}`);
    return { sent: false, reason: OPERATOR_EMAILS_OFF };
  }
  if (!cfg.enabled) {
    console.log(`📧 [NOTIFY:console] ${subject}\n${text}`);
    return { sent: false, reason: "RESEND_API_KEY or NOTIFY_TO_EMAIL not set in env" };
  }
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${cfg.apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: cfg.fromEmail, to: cfg.toEmail, subject, html, text }),
    });
    if (!res.ok) {
      const errText = await res.text();
      console.error(`📧 [NOTIFY:error] Resend API ${res.status}: ${errText}`);
      return { sent: false, reason: `Resend API error: ${res.status}` };
    }
    console.log(`📧 [NOTIFY:sent] "${subject}" → ${cfg.toEmail}`);
    return { sent: true };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error(`📧 [NOTIFY:exception] ${msg}`);
    return { sent: false, reason: msg };
  }
}

/* ── feedback ─────────────────────────────────────────────────────────── */

export interface FeedbackNotification {
  kind: string;
  message: string;
  rating: number | null;
  /** what the sender typed, if they chose to — never required */
  email: string | null;
  path: string | null;
  city: string | null;
  viewState: string | null;
  viewport: string | null;
}

const KIND_HE: Record<string, string> = {
  bug: "🐞 באג",
  idea: "💡 הצעה",
  data: "📊 נתון שגוי",
  rating: "⭐ דירוג",
};

/**
 * Email one feedback submission.
 *
 * WHY THIS EXISTS
 * The feedback widget wrote to app.db and stopped there. Nothing read that
 * table and nothing told anyone a message had arrived, so every report sent
 * since launch sat unseen — a form that silently discards is worse than no
 * form, because the sender believes they were heard.
 *
 * NEVER BLOCKS THE SUBMISSION. The database write is the source of truth and
 * happens first; this runs after and its failure is logged, not surfaced. A
 * visitor must not see "failed to send" because OUR mail provider is down when
 * their message is already safely stored.
 *
 * Reply-To carries the sender's address when they gave one, so answering is a
 * plain reply. From must stay a verified domain — putting the visitor's address
 * there gets the mail rejected by SPF.
 */
export async function sendFeedbackNotification(f: FeedbackNotification): Promise<{ sent: boolean; reason?: string }> {
  const cfg = loadConfig();
  const label = KIND_HE[f.kind] ?? f.kind;

  if (!cfg.enabled) {
    console.log(`📧 [FEEDBACK:console] ${label} — RESEND_API_KEY / NOTIFY_TO_EMAIL not set.`);
    console.log(`     ${f.message.slice(0, 200)}`);
    return { sent: false, reason: "RESEND_API_KEY or NOTIFY_TO_EMAIL not set" };
  }

  const row = (k: string, v: string | null) =>
    v ? `<tr><td style="padding:4px 10px;color:#64748b;white-space:nowrap">${htmlEscape(k)}</td><td style="padding:4px 10px;color:#0f172a">${htmlEscape(v)}</td></tr>` : "";

  const html = `<!DOCTYPE html><html dir="rtl" lang="he"><head><meta charset="utf-8"/></head>
<body style="font-family:system-ui,-apple-system,'Segoe UI',Arial,sans-serif;background:#f8fafc;padding:24px">
  <div style="max-width:620px;margin:0 auto;background:#fff;border:1px solid #e2e8f0;border-radius:14px;overflow:hidden">
    <div style="background:#4338ca;color:#fff;padding:14px 18px;font-weight:800">${htmlEscape(label)} — קרנף אנליסט</div>
    <div style="padding:18px">
      <div style="white-space:pre-wrap;font-size:15px;line-height:1.7;color:#0f172a;border-inline-start:3px solid #c7d2fe;padding-inline-start:12px">${htmlEscape(f.message)}</div>
      <table style="margin-top:16px;border-collapse:collapse;font-size:13px">
        ${row("דירוג", f.rating != null ? `${f.rating}/5` : null)}
        ${row("מאת", f.email)}
        ${row("עמוד", f.path)}
        ${row("עיר", f.city)}
        ${row("תצוגה", f.viewState)}
        ${row("מסך", f.viewport)}
      </table>
      ${f.email ? `<p style="margin-top:16px;font-size:13px;color:#475569">אפשר להשיב ישירות למייל הזה — התשובה תגיע ל-${htmlEscape(f.email)}.</p>` : `<p style="margin-top:16px;font-size:13px;color:#94a3b8">השולח לא השאיר כתובת, אין למי להשיב.</p>`}
    </div>
  </div>
</body></html>`;

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${cfg.apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: cfg.fromEmail,
        to: cfg.toEmail,
        subject: `${label} — קרנף אנליסט${f.city ? ` · ${f.city}` : ""}`,
        html,
        // Only when supplied. An invalid Reply-To is rejected outright, so a
        // malformed address would cost us the whole message.
        ...(f.email && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(f.email) ? { reply_to: f.email } : {}),
      }),
    });
    if (!res.ok) {
      const t = await res.text();
      console.error(`📧 [FEEDBACK:error] Resend ${res.status}: ${t.slice(0, 300)}`);
      return { sent: false, reason: `Resend ${res.status}` };
    }
    console.log(`📧 [FEEDBACK:sent] ${label} → ${cfg.toEmail}`);
    return { sent: true };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error(`📧 [FEEDBACK:exception] ${msg}`);
    return { sent: false, reason: msg };
  }
}
