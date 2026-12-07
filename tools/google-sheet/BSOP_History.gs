/** @OnlyCurrentDoc */
/**
 * BSOP History – receives processing summaries from the BSOP web app and
 * adds them as rows to the "History" tab of this Google Sheet.
 *
 * Setup: paste into Extensions → Apps Script, run setup() once, then
 * Deploy → New deployment → Web app (Execute as: Me, Who has access: Anyone).
 * Only adds rows; nothing can be read through the web app.
 */

const SHEET_NAME = 'History';
const HEADERS = ['When', 'Step', 'Picklist', 'City', 'Result', 'Details', 'Error', 'BSOP version'];
const STEPS = ['Bulk', 'Orders', 'Overlays', 'Late Orders', 'Rename'];
const RESULTS = ['OK', 'Failed', 'Skipped'];

// Run once from the editor (select "setup", click Run) to create the tab and approve access.
function setup() {
  getSheet_();
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    const data = JSON.parse(e.postData.contents);
    if (data.app !== 'BSOP' || !Array.isArray(data.rows)) return reply_('ignored');

    const now = new Date();
    const rows = data.rows.slice(0, 100)
      .filter(r => STEPS.includes(r.step) && RESULTS.includes(r.result))
      .map(r => [now, r.step, clean_(r.picklist), clean_(r.city), r.result,
                 clean_(r.details), clean_(r.error), clean_(data.version)]);
    if (!rows.length) return reply_('ignored');

    lock.waitLock(20000);
    const sheet = getSheet_();
    sheet.getRange(sheet.getLastRow() + 1, 1, rows.length, HEADERS.length).setValues(rows);
    return reply_('ok');
  } catch (err) {
    return reply_('error');
  } finally {
    try { lock.releaseLock(); } catch (e) { /* not held */ }
  }
}

// Plain text only, limited length, and never treated as a formula.
function clean_(value) {
  let s = value == null ? '' : String(value).slice(0, 500);
  if (/^[=+\-@]/.test(s)) s = "'" + s;
  return s;
}

function getSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(SHEET_NAME, 0);
    sheet.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS])
      .setFontWeight('bold').setBackground('#2f6f7e').setFontColor('#ffffff');
    sheet.setFrozenRows(1);
    sheet.getRange('A:A').setNumberFormat('ddd m/d/yyyy h:mm am/pm');
    [170, 95, 260, 110, 75, 300, 320, 110].forEach((w, i) => sheet.setColumnWidth(i + 1, w));
    const failed = SpreadsheetApp.newConditionalFormatRule()
      .whenFormulaSatisfied('=$E2="Failed"')
      .setBackground('#f8d7da').setFontColor('#8a1c1c')
      .setRanges([sheet.getRange('A2:H')])
      .build();
    sheet.setConditionalFormatRules([failed]);
    const blank = ss.getSheetByName('Sheet1');
    if (blank && blank.getLastRow() === 0 && ss.getSheets().length > 1) ss.deleteSheet(blank);
  }
  return sheet;
}

function reply_(status) {
  return ContentService.createTextOutput(JSON.stringify({ status }))
    .setMimeType(ContentService.MimeType.JSON);
}
