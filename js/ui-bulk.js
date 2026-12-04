// Page wiring for the Bulk Totals tab.

import { readPicklistBulk, writeBulkToWorkbook } from './bulk.js';
import { Workbook } from './xlsx-patch.js';
import { WorkbookFile, canSaveInPlace, downloadBytes } from './workbook-file.js';
import { makeLogger, setupPdfPicker } from './ui-common.js';

const $ = id => document.getElementById(id);
const runBtn = $('bulk-run');
const wbName = $('bulk-wb-name');
const wbNote = $('bulk-wb-note');
const wbInput = $('bulk-wb-input');
const downloadBtn = $('bulk-download');
const log = makeLogger($('bulk-log'));

const totals = new WorkbookFile('totals');
let lastSaved = null;    // {bytes, name} of the most recent result

const picker = setupPdfPicker({
  drop: $('bulk-drop'), input: $('bulk-files'), list: $('bulk-file-list'), log,
  onChange: () => updateRunState(),
});

function updateRunState() {
  runBtn.disabled = !(picker.files.length && totals.chosen);
}

function showWorkbook() {
  wbName.textContent = totals.name || 'No workbook chosen';
  wbName.classList.toggle('chosen', totals.chosen);
  wbNote.textContent = totals.savesInPlace
    ? 'Changes are saved straight into this file. Close it in Excel before processing.'
    : canSaveInPlace
      ? ''
      : 'This browser can’t save into the file directly – an updated copy will be downloaded. Use Edge or Chrome to save in place.';
  updateRunState();
}

$('bulk-wb-btn').addEventListener('click', async () => {
  if (canSaveInPlace) {
    try { await totals.pick(); } catch (e) { if (e.name !== 'AbortError') log(`ERROR: ${e.message}`, 'err'); return; }
    log(`Workbook: ${totals.name}`);
    showWorkbook();
  } else {
    wbInput.click();
  }
});
wbInput.addEventListener('change', () => {
  if (wbInput.files[0]) { totals.useFile(wbInput.files[0]); log(`Workbook: ${totals.name}`); showWorkbook(); }
});

downloadBtn.addEventListener('click', () => {
  if (lastSaved) downloadBytes(lastSaved.bytes, lastSaved.name);
});

runBtn.addEventListener('click', async () => {
  runBtn.disabled = true;
  downloadBtn.hidden = true;

  // Ask for permission to edit the workbook first, while this still counts as a click.
  try {
    if (!(await totals.ensurePermission())) {
      log('Permission to edit the workbook was not given.', 'err');
      updateRunState();
      return;
    }
  } catch (e) {
    log(`ERROR: ${e.message}`, 'err');
    updateRunState();
    return;
  }

  const files = picker.files;
  log('');
  log.rule();
  log(`Bulk totals for ${files.length} file(s) into ${totals.name}`, 'head');
  log(`Started: ${new Date().toLocaleString()}`);
  log.rule();

  let wb;
  try {
    wb = Workbook.open(await totals.read());
  } catch (e) {
    log(`ERROR opening ${totals.name}: ${e.message}`, 'err');
    updateRunState();
    return;
  }

  let ok = 0, failed = 0;
  for (const [i, file] of files.entries()) {
    log('');
    log(`[${i + 1}/${files.length}] ${file.name}`, 'head');
    try {
      const data = await readPicklistBulk(new Uint8Array(await file.arrayBuffer()));
      if (!data.items.length) throw new Error('No items found in the Bulk Delivery Order');
      if (!data.location) throw new Error('Could not find the drop-off location');
      log(`  Drop-off location: ${data.location}`);
      log(`  Total city orders: ${data.totalOrders ?? '(not found)'}`);
      log(`  Items read: ${data.items.length}`);
      const r = writeBulkToWorkbook(wb, data, m => log('  ' + m, 'warn'));
      log(`  Wrote ${r.matched} quantities to "${r.sheetName}" column ${r.column}`);
      if (r.missing.length) log(`  Expected but not in the picklist: ${r.missing.join(', ')}`, 'warn');
      if (r.notWritten.length) log(`  In the picklist but no row on the sheet (not written): ${r.notWritten.join(', ')}`, 'warn');
      log(`  [OK] ${file.name}`, 'ok');
      ok++;
    } catch (e) {
      console.error(e);
      log(`  [FAILED] ${e.message}`, 'err');
      failed++;
    }
  }

  if (ok) {
    const bytes = wb.save();
    lastSaved = { bytes, name: totals.name };
    log('');
    if (totals.savesInPlace) {
      try {
        await totals.write(bytes);
        log(`[OK] Saved ${totals.name}`, 'ok');
      } catch (e) {
        log(`ERROR: ${e.message}`, 'err');
        log('You can also download the updated workbook with the button above.', 'warn');
      }
      downloadBtn.hidden = false;
    } else {
      downloadBytes(bytes, totals.name);
      log(`[OK] Downloaded the updated ${totals.name} – replace your copy with it.`, 'ok');
      downloadBtn.hidden = false;
    }
  }

  log('');
  log.rule();
  log(`DONE: ${ok} succeeded, ${failed} failed`, failed ? 'err' : 'ok');
  log.rule();
  updateRunState();
});

(async () => {
  if (await totals.restore()) log(`Using the workbook from last time: ${totals.name}`);
  showWorkbook();
  log('Ready. Choose picklist PDF file(s) and the Totals workbook.');
})();
