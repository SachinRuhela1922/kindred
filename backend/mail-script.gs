// Google Apps Script mail relay for Kindred OTP emails. Paste into a project at https://script.google.com,
// run authorize() once, then Deploy > New deployment > Web app (Execute as: Me, Who has access: Anyone).
// Put the /exec URL in the backend's MAIL_SCRIPT_URL.
// The caller only sends a one-time id; the mail itself is always fetched from our own backend.
const BACKEND = 'https://kindred-backend-dpci.onrender.com';

function doPost(e) {
  try {
    const id = String(JSON.parse(e.postData.contents).id || '');
    if (!/^[\w-]{43}$/.test(id)) return reply({ ok: false, error: 'bad request' });
    const res = UrlFetchApp.fetch(BACKEND + '/api/mail-outbox/' + id, { muteHttpExceptions: true });
    if (res.getResponseCode() !== 200) return reply({ ok: false, error: 'unknown id' });
    const m = JSON.parse(res.getContentText());
    MailApp.sendEmail({ to: m.to, subject: m.subject, body: m.text, htmlBody: m.html, name: 'Kindred' });
    return reply({ ok: true });
  } catch (err) {
    return reply({ ok: false, error: String(err.message || err) });
  }
}

function reply(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

// Run once from the editor to grant the "send email" and "connect to an external service" permissions
function authorize() {
  MailApp.getRemainingDailyQuota();
  UrlFetchApp.fetch(BACKEND, { muteHttpExceptions: true });
}
