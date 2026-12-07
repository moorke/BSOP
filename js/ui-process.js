// Page wiring for the Process Orders tab:
//   1. choose this week's picklists
//   2. Bulk Totals      -> Totals_New.xlsx
//   3. Orders           -> Truck workbooks   (appears when step 2 succeeds)
//   4. Apply Overlays   -> finished PDFs     (appears when step 3 succeeds)
// Steps 2-4 sit side by side with their space reserved, so the status window
// below never moves.

import { readPicklistBulk, writeBulkToWorkbook } from './bulk.js';
import { readPicklistOrders, writeOrdersToWorkbook, workbookKeyFor } from './orders.js';
import { processPicklist, combinePdfs, loadOverlayBytes } from './overlay.js';
import { Workbook } from './xlsx-patch.js';
import { downloadBytes } from './workbook-file.js';
import { excelFolder, canSaveInPlace, onFolderChange, folderReady } from './ui-folder.js';
import { outputFolder, setupOutputBar } from './ui-output.js';
import { makeLogger, setupPdfPicker } from './ui-common.js';
import { EXCEL_FILES, OVERLAY_FILES } from './config.js';
import { reportHistory } from './history.js';

const $ = id => document.getElementById(id);
const log = makeLogger($('proc-log'));
const bulkBtn = $('proc-bulk');
const ordersBtn = $('proc-orders');
const overlaysBtn = $('proc-overlays');
const step3 = $('proc-step3'), ghost3 = $('proc-ghost3');
const step4 = $('proc-step4'), ghost4 = $('proc-ghost4');
const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

setupOutputBar('proc-');

// Browsers without folder access choose the workbooks here instead.
$('proc-fallback').hidden = canSaveInPlace;
let fallbackTotals = null;
let fallbackTrucks = new Map();
$('proc-totals-input').addEventListener('change', e => { fallbackTotals = e.target.files[0] || null; updateButtons(); });
$('proc-truck-input').addEventListener('change', e => {
  fallbackTrucks = new Map([...e.target.files].map(f => [f.name, f]));
  updateButtons();
});

let busy = false;
let bulkDone = false;
let ordersDone = false;
let overlaysDone = false;

const picker = setupPdfPicker({
  drop: $('proc-drop'), input: $('proc-files'), list: $('proc-file-list'), log,
  onChange: () => { bulkDone = false; ordersDone = false; overlaysDone = false; updateButtons(); },
});

function showStep(step, ghost, on) {
  step.hidden = !on;
  ghost.hidden = on;
}

function updateButtons() {
  showStep(step3, ghost3, bulkDone);
  showStep(step4, ghost4, bulkDone && ordersDone);
  // When all four steps are done, steps 3 and 4 give way to "Processing Complete".
  const complete = bulkDone && ordersDone && overlaysDone;
  $('proc-slot3').hidden = complete;
  $('proc-slot4').hidden = complete;
  $('proc-complete').hidden = !complete;
  const haveFiles = picker.files.length > 0;
  bulkBtn.disabled = busy || !haveFiles || !(canSaveInPlace ? excelFolder.connected : fallbackTotals);
  ordersBtn.disabled = busy || !(canSaveInPlace ? excelFolder.connected : fallbackTrucks.size);
  overlaysBtn.disabled = busy;
}
onFolderChange(updateButtons);

// Ask for permission to edit the Excel Files folder (call at the start of a click).
async function excelPermission() {
  if (!canSaveInPlace) return true;
  try {
    if (await excelFolder.ensurePermission()) return true;
  } catch (e) {
    log(`ERROR: ${e.message}`, 'err');
    return false;
  }
  log('Permission to edit the Excel Files folder was not given.', 'err');
  return false;
}

// Save a workbook back to the folder, or download it.
// Returns '' when saved, otherwise the error message.
async function saveWorkbook(name, bytes) {
  if (canSaveInPlace) {
    try {
      await excelFolder.write(name, bytes);
      log(`[OK] Saved ${name}`, 'ok');
      return '';
    } catch (e) {
      log(`ERROR: ${e.message}`, 'err');
      log.link('Download the updated workbook instead: ', name, URL.createObjectURL(new Blob([bytes], { type: XLSX })), { download: name, cls: '' });
      return e.message;
    }
  }
  downloadBytes(bytes, name);
  log(`[OK] Downloaded the updated ${name} – replace your copy with it.`, 'ok');
  return '';
}

// A history row for one picklist.
const okRow = (step, file, city, details) => ({ step, picklist: file.name, city: city || '', result: 'OK', details, error: '' });
const failRow = (step, file, error, city = '') => ({ step, picklist: file.name, city, result: 'Failed', details: '', error });

// Mark the picklists that went into a workbook as failed when it couldn't be saved.
function failUnsaved(rows, error) {
  for (const r of rows) if (r.result === 'OK') { r.result = 'Failed'; r.error = error; }
}

// Run one step. task() returns its history rows; they're sent to the
// history sheet (if set up). An error that stops the whole step is reported
// as a failure for every picklist.
async function run(title, step, files, task) {
  busy = true;
  updateButtons();
  log('');
  log.rule();
  log(title, 'head');
  log(`Started: ${new Date().toLocaleString()}`);
  log.rule();
  let rows = [];
  try {
    rows = (await task()) || [];
  } catch (e) {
    console.error(e);
    log(`ERROR: ${e.message}`, 'err');
    rows = files.map(f => failRow(step, f, e.message));
  } finally {
    busy = false;
    updateButtons();
  }
  reportHistory(rows, log);
}

// --------------------------------------------------------------- step 2

bulkBtn.addEventListener('click', async () => {
  if (!(await excelPermission())) return;
  bulkDone = false;
  ordersDone = false;
  overlaysDone = false;
  const files = picker.files;
  await run(`BULK TOTALS – ${files.length} picklist(s)`, 'Bulk', files, async () => {
    const name = canSaveInPlace ? EXCEL_FILES.totals : fallbackTotals.name;
    const wb = Workbook.open(canSaveInPlace ? await excelFolder.read(name) : new Uint8Array(await fallbackTotals.arrayBuffer()));
    let failed = 0;
    const rows = [];
    for (const [i, file] of files.entries()) {
      log(`[${i + 1}/${files.length}] ${file.name}`, 'head');
      try {
        const data = await readPicklistBulk(new Uint8Array(await file.arrayBuffer()));
        if (!data.items.length) throw new Error('No items found in the Bulk Delivery Order');
        if (!data.location) throw new Error('Could not find the drop-off location');
        const r = writeBulkToWorkbook(wb, data);
        log(`  ${data.location}: ${r.matched} quantities and ${data.totalOrders ?? '?'} city orders written to "${r.sheetName}" column ${r.column}`);
        rows.push(okRow('Bulk', file, data.location,
          `${r.matched} quantities, ${data.totalOrders ?? '?'} city orders → ${name} "${r.sheetName}" col ${r.column}`));
      } catch (e) {
        failed++;
        log(`  [FAILED] ${e.message}`, 'err');
        rows.push(failRow('Bulk', file, e.message));
      }
    }
    if (failed === files.length) { log(`DONE: all ${failed} failed – nothing saved`, 'err'); return rows; }
    const saveError = await saveWorkbook(name, wb.save());
    if (saveError) failUnsaved(rows, `Could not save ${name}: ${saveError}`);
    bulkDone = !saveError && failed === 0;
    log(`DONE: ${files.length - failed} succeeded, ${failed} failed`, failed || saveError ? 'err' : 'ok');
    if (bulkDone) log('Next: step 3, Orders.', 'ok');
    return rows;
  });
});

// --------------------------------------------------------------- step 3

ordersBtn.addEventListener('click', async () => {
  if (!(await excelPermission())) return;
  ordersDone = false;
  overlaysDone = false;
  const files = picker.files;
  await run(`ORDERS – ${files.length} picklist(s)`, 'Orders', files, async () => {
    const books = new Map();
    const bookFor = async name => {
      if (!books.has(name)) {
        let bytes;
        if (canSaveInPlace) bytes = await excelFolder.read(name);
        else {
          const f = fallbackTrucks.get(name);
          if (!f) throw new Error(`Choose ${name} under Workbooks as well`);
          bytes = new Uint8Array(await f.arrayBuffer());
        }
        books.set(name, Workbook.open(bytes));
      }
      return books.get(name);
    };

    let failed = 0, recipients = 0;
    const rows = [];
    const rowsByBook = new Map();      // workbook name -> rows written into it
    for (const [i, file] of files.entries()) {
      log(`[${i + 1}/${files.length}] ${file.name}`, 'head');
      try {
        const { location, orders } = await readPicklistOrders(new Uint8Array(await file.arrayBuffer()));
        if (!location) throw new Error('Could not find the drop-off location');
        const key = workbookKeyFor(location);
        if (!key) throw new Error(`Unknown drop-off location "${location}" – add it to js/config.js`);
        if (!orders.length) throw new Error('No orders found');
        const wbName = EXCEL_FILES[key];
        const r = writeOrdersToWorkbook(await bookFor(wbName), location, orders);
        log(`  ${location}: ${orders.length} order(s) written to "${r.sheetName}" in ${wbName}, rows ${r.rows}`);
        recipients += orders.length;
        const row = okRow('Orders', file, location, `${orders.length} orders → ${wbName} "${r.sheetName}" rows ${r.rows}`);
        rows.push(row);
        if (!rowsByBook.has(wbName)) rowsByBook.set(wbName, []);
        rowsByBook.get(wbName).push(row);
      } catch (e) {
        failed++;
        log(`  [FAILED] ${e.message}`, 'err');
        rows.push(failRow('Orders', file, e.message));
      }
    }
    let allSaved = true;
    for (const [name, wb] of books) {
      const saveError = await saveWorkbook(name, wb.save());
      if (saveError) { allSaved = false; failUnsaved(rowsByBook.get(name) || [], `Could not save ${name}: ${saveError}`); }
    }
    ordersDone = failed === 0 && books.size > 0 && allSaved;
    log(`DONE: ${files.length - failed} succeeded, ${failed} failed, ${recipients} orders`, failed || !allSaved ? 'err' : 'ok');
    if (ordersDone) log('Next: step 4, Apply Overlays.', 'ok');
    return rows;
  });
});

// --------------------------------------------------------------- step 4

overlaysBtn.addEventListener('click', async () => {
  // Permission to save into the finished-files folder (while this is still a click).
  let useFolder = false;
  if (canSaveInPlace && outputFolder.connected) {
    try { useFolder = await outputFolder.ensurePermission(); } catch { useFolder = false; }
    if (!useFolder) log('Permission to save into the folder was not given – files will be downloaded instead.', 'err');
  }
  overlaysDone = false;
  const files = picker.files;
  await run(`APPLY OVERLAYS – ${files.length} picklist(s)`, 'Overlays', files, async () => {
    const overlayBytes = await loadOverlayBytes(OVERLAY_FILES);

    // Returns where the file went, for the history.
    const deliver = async (name, bytes) => {
      const url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
      if (useFolder) {
        try {
          await outputFolder.write(name, bytes, { create: true });
          log.link(`  [OK] Saved to ${outputFolder.name}: `, name, url);
          return `saved to ${outputFolder.name} as ${name}`;
        } catch (e) {
          log(`  ERROR saving ${name}: ${e.message}`, 'err');
        }
      }
      log.link('  [OK] Ready – click to download: ', name, url, { download: name });
      return `${name} offered for download (not saved to a folder)`;
    };

    let failed = 0, recipients = 0;
    const finished = [];
    const rows = [];
    for (const [i, file] of files.entries()) {
      log(`[${i + 1}/${files.length}] ${file.name}`, 'head');
      try {
        const res = await processPicklist(new Uint8Array(await file.arrayBuffer()), file.name, {
          overlayBytes, log: (m, cls) => log('  ' + m, cls),
        });
        const first = res.pairs[0].binNumber;
        const last = res.pairs[res.pairs.length - 1].binNumber;
        log(`  ${res.dropoff || ''}: ${res.pairs.length} order(s), bins ${first} to ${last}`);
        const where = await deliver(res.outputName, res.outputBytes);
        finished.push(res.outputBytes);
        recipients += res.pairs.length;
        rows.push(okRow('Overlays', file, res.dropoff, `${res.pairs.length} orders, bins ${first}–${last}, ${where}`));
      } catch (e) {
        failed++;
        log(`  [FAILED] ${e.message}`, 'err');
        rows.push(failRow('Overlays', file, e.message));
      }
    }
    if ($('proc-combine').checked && finished.length >= 2) {
      try {
        await deliver('combined_with_overlays.pdf', await combinePdfs(finished));
      } catch (e) {
        log(`ERROR combining files: ${e.message} (the separate files are still available)`, 'err');
      }
    }
    log(`DONE: ${files.length - failed} succeeded, ${failed} failed, ${recipients} orders`, failed ? 'err' : 'ok');
    overlaysDone = failed === 0;
    if (overlaysDone) log('Processing complete.', 'ok');
    return rows;
  });
});

folderReady.then(() => {
  updateButtons();
  log('Ready. Choose this week\'s picklist PDF file(s), then click Bulk.');
});
