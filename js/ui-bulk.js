// Page wiring for the Bulk Totals tab.

import { readPicklistBulk, writeBulkToWorkbook } from './bulk.js';
import { Workbook } from './xlsx-patch.js';
import { downloadBytes } from './workbook-file.js';
import { excelFolder, canSaveInPlace, onFolderChange, folderReady } from './ui-folder.js';
import { makeLogger, setupPdfPicker } from './ui-common.js';
import { EXCEL_FILES } from './config.js';

const $ = id => document.getElementById(id);
const runBtn = $('bulk-run');
const downloadBtn = $('bulk-download');
const fallbackStep = $('bulk-wb-step');      // only for browsers that can't use the folder
const wbInput = $('bulk-wb-input');
const log = makeLogger($('bulk-log'));
const TOTALS = EXCEL_FILES.totals;

let fallbackFile = null;
let lastSaved = null;

const picker = setupPdfPicker({
  drop: $('bulk-drop'), input: $('bulk-files'), list: $('bulk-file-list'), log,
  onChange: () => updateRunState(),
});

function updateRunState() {
  const haveWorkbook = canSaveInPlace ? excelFolder.connected : !!fallbackFile;
  runBtn.disabled = !(picker.files.length && haveWorkbook);
}

fallbackStep.hidden = canSaveInPlace;
$('bulk-run-num').textContent = canSaveInPlace ? '2' : '3';
wbInput.addEventListener('change', () => {
  fallbackFile = wbInput.files[0] || null;
  if (fallbackFile) log(`Workbook: ${fallbackFile.name}`);
  updateRunState();
});
onFolderChange(updateRunState);

downloadBtn.addEventListener('click', () => {
  if (lastSaved) downloadBytes(lastSaved.bytes, lastSaved.name);
});

runBtn.addEventListener('click', async () => {
  runBtn.disabled = true;
  downloadBtn.hidden = true;
  const inPlace = canSaveInPlace;

  // Ask for permission to edit the folder first, while this still counts as a click.
  if (inPlace) {
    try {
      if (!(await excelFolder.ensurePermission())) {
        log('Permission to edit the Excel Files folder was not given.', 'err');
        updateRunState();
        return;
      }
    } catch (e) {
      log(`ERROR: ${e.message}`, 'err');
      updateRunState();
      return;
    }
  }

  const files = picker.files;
  const wbName = inPlace ? TOTALS : fallbackFile.name;
  log('');
  log.rule();
  log(`Bulk totals for ${files.length} file(s) into ${wbName}`, 'head');
  log(`Started: ${new Date().toLocaleString()}`);
  log.rule();

  let wb;
  try {
    const bytes = inPlace ? await excelFolder.read(TOTALS) : new Uint8Array(await fallbackFile.arrayBuffer());
    wb = Workbook.open(bytes);
  } catch (e) {
    log(`ERROR opening ${wbName}: ${e.message}`, 'err');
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
    lastSaved = { bytes, name: wbName };
    log('');
    if (inPlace) {
      try {
        await excelFolder.write(TOTALS, bytes);
        log(`[OK] Saved ${TOTALS}`, 'ok');
      } catch (e) {
        log(`ERROR: ${e.message}`, 'err');
        log('You can also download the updated workbook with the button above.', 'warn');
        downloadBtn.hidden = false;
      }
    } else {
      downloadBytes(bytes, wbName);
      log(`[OK] Downloaded the updated ${wbName} – replace your copy with it.`, 'ok');
      downloadBtn.hidden = false;
    }
  }

  log('');
  log.rule();
  log(`DONE: ${ok} succeeded, ${failed} failed`, failed ? 'err' : 'ok');
  log.rule();
  updateRunState();
});

folderReady.then(() => {
  updateRunState();
  log(canSaveInPlace
    ? `Ready. Choose picklist PDF file(s); quantities go into ${TOTALS}.`
    : 'Ready. Choose picklist PDF file(s) and the Totals workbook.');
});
