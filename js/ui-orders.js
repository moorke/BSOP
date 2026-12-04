// Page wiring for the Orders tab.

import { readPicklistOrders, writeOrdersToWorkbook, workbookKeyFor } from './orders.js';
import { Workbook } from './xlsx-patch.js';
import { downloadBytes } from './workbook-file.js';
import { excelFolder, canSaveInPlace, onFolderChange, folderReady } from './ui-folder.js';
import { makeLogger } from './ui-common.js';
import { bulkDoneFiles, onWeekChange, showTab } from './week.js';
import { EXCEL_FILES } from './config.js';

const $ = id => document.getElementById(id);
const runBtn = $('orders-run');
const nextBtn = $('orders-next');
nextBtn.addEventListener('click', () => showTab('overlay'));
const downloadBox = $('orders-downloads');
const fallbackStep = $('orders-wb-step');
const wbInput = $('orders-wb-input');
const log = makeLogger($('orders-log'));

let fallbackFiles = new Map();     // workbook file name -> File (browsers without folder access)

const waiting = $('orders-waiting');
const fileList = $('orders-file-list');
$('orders-go-bulk').addEventListener('click', () => showTab('bulk'));

// Orders always uses the picklists Bulk Totals has just processed.
function showPicklists() {
  const files = bulkDoneFiles();
  if (!files.length) nextBtn.hidden = true;
  waiting.hidden = files.length > 0;
  fileList.innerHTML = '';
  for (const f of files) {
    const li = document.createElement('li');
    const name = document.createElement('span');
    const size = document.createElement('span');
    name.textContent = f.name;
    size.className = 'size';
    size.textContent = `${Math.round(f.size / 1024)} KB`;
    li.append(name, size);
    fileList.appendChild(li);
  }
  updateRunState();
}
onWeekChange(showPicklists);

function updateRunState() {
  const haveWorkbooks = canSaveInPlace ? excelFolder.connected : fallbackFiles.size > 0;
  runBtn.disabled = !(bulkDoneFiles().length && haveWorkbooks);
}

fallbackStep.hidden = canSaveInPlace;
$('orders-run-num').textContent = canSaveInPlace ? '2' : '3';
wbInput.addEventListener('change', () => {
  fallbackFiles = new Map([...wbInput.files].map(f => [f.name, f]));
  if (fallbackFiles.size) log(`Workbook(s): ${[...fallbackFiles.keys()].join(', ')}`);
  updateRunState();
});
onFolderChange(updateRunState);

function offerDownload(name, bytes) {
  const btn = document.createElement('button');
  btn.className = 'secondary';
  btn.textContent = `Download ${name}`;
  btn.addEventListener('click', () => downloadBytes(bytes, name));
  downloadBox.appendChild(btn);
  downloadBox.hidden = false;
}

runBtn.addEventListener('click', async () => {
  runBtn.disabled = true;
  nextBtn.hidden = true;
  downloadBox.innerHTML = '';
  downloadBox.hidden = true;
  const inPlace = canSaveInPlace;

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

  const files = bulkDoneFiles();
  log('');
  log.rule();
  log(`Orders for ${files.length} file(s)`, 'head');
  log(`Started: ${new Date().toLocaleString()}`);
  log.rule();

  const books = new Map();         // workbook file name -> Workbook (opened once, saved once)
  async function bookFor(name) {
    if (books.has(name)) return books.get(name);
    let bytes;
    if (inPlace) bytes = await excelFolder.read(name);
    else {
      const f = fallbackFiles.get(name);
      if (!f) throw new Error(`Choose ${name} in step 2 as well`);
      bytes = new Uint8Array(await f.arrayBuffer());
    }
    const wb = Workbook.open(bytes);
    books.set(name, wb);
    return wb;
  }

  let ok = 0, failed = 0, recipients = 0;
  for (const [i, file] of files.entries()) {
    log('');
    log(`[${i + 1}/${files.length}] ${file.name}`, 'head');
    try {
      const { location, orders } = await readPicklistOrders(new Uint8Array(await file.arrayBuffer()));
      if (!location) throw new Error('Could not find the drop-off location');
      const key = workbookKeyFor(location);
      if (!key) throw new Error(`Unknown drop-off location "${location}" – add it to js/config.js`);
      if (!orders.length) throw new Error('No orders found');
      const wbName = EXCEL_FILES[key];
      log(`  Drop-off location: ${location}`);
      const r = writeOrdersToWorkbook(await bookFor(wbName), location, orders);
      log(`  ${orders.length} order(s) written to "${r.sheetName}" in ${wbName}, rows ${r.rows}`);
      for (const o of orders) log(`    ${o.recipient}  (${o.ward})  – ${o.items.filter(it => it.qty !== '').length} items ordered`);
      log(`  [OK] ${file.name}`, 'ok');
      ok++;
      recipients += orders.length;
    } catch (e) {
      console.error(e);
      log(`  [FAILED] ${e.message}`, 'err');
      failed++;
    }
  }

  for (const [name, wb] of books) {
    const bytes = wb.save();
    if (inPlace) {
      try {
        await excelFolder.write(name, bytes);
        log(`[OK] Saved ${name}`, 'ok');
      } catch (e) {
        log(`ERROR: ${e.message}`, 'err');
        offerDownload(name, bytes);
      }
    } else {
      downloadBytes(bytes, name);
      log(`[OK] Downloaded the updated ${name} – replace your copy with it.`, 'ok');
      offerDownload(name, bytes);
    }
  }

  if (ok) nextBtn.hidden = false;
  log('');
  log.rule();
  log(`DONE: ${ok} succeeded, ${failed} failed, ${recipients} orders`, failed ? 'err' : 'ok');
  log.rule();
  updateRunState();
});

folderReady.then(() => {
  showPicklists();
  log('Ready. Run Bulk Totals first; Orders then uses the same picklists.');
});
