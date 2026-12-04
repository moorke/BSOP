// Page wiring for the Overlays panel.

import { OVERLAY_FILES } from './config.js';
import { processPicklist, combinePdfs, loadOverlayBytes } from './overlay.js';

const $ = id => document.getElementById(id);
const filesInput = $('files');
const drop = $('drop');
const fileList = $('file-list');
const startInput = $('start-number');
const runBtn = $('run');
const logEl = $('log');
const resultsBox = $('results');
const resultList = $('result-list');

let selected = [];       // File objects
let outputs = [];        // {name, blob}

// ------------------------------------------------------------------ logging

function log(msg, cls) {
  const line = document.createElement('div');
  if (cls) line.className = cls;
  line.textContent = msg;
  logEl.appendChild(line);
  logEl.scrollTop = logEl.scrollHeight;
}

// ------------------------------------------------------------ file choosing

function setFiles(list) {
  selected = [...list].filter(f => /\.pdf$/i.test(f.name) || f.type === 'application/pdf');
  fileList.innerHTML = '';
  for (const f of selected) {
    const li = document.createElement('li');
    li.innerHTML = '<span></span><span class="size"></span>';
    li.children[0].textContent = f.name;
    li.children[1].textContent = `${Math.round(f.size / 1024)} KB`;
    fileList.appendChild(li);
  }
  if (selected.length) {
    log(`Selected ${selected.length} file(s):`);
    selected.forEach(f => log(`  - ${f.name}`));
  }
  updateRunState();
}

filesInput.addEventListener('change', () => setFiles(filesInput.files));
['dragenter', 'dragover'].forEach(ev => drop.addEventListener(ev, e => {
  e.preventDefault(); drop.classList.add('over');
}));
['dragleave', 'drop'].forEach(ev => drop.addEventListener(ev, e => {
  e.preventDefault(); drop.classList.remove('over');
}));
drop.addEventListener('drop', e => setFiles(e.dataTransfer.files));

// ----------------------------------------------------------------- options

const mode = () => document.querySelector('input[name=mode]:checked').value;

function lateStartNumber() {
  const n = Number(startInput.value);
  return Number.isInteger(n) && n > 0 ? n : null;
}

function updateRunState() {
  startInput.disabled = mode() !== 'late';
  const ok = selected.length > 0 && (mode() !== 'late' || lateStartNumber() !== null);
  runBtn.disabled = !ok;
}

document.querySelectorAll('input[name=mode]').forEach(r => r.addEventListener('change', () => {
  updateRunState();
  if (mode() === 'late') startInput.focus();
}));
startInput.addEventListener('input', updateRunState);

// ------------------------------------------------------------------ results

function addResult(name, bytes, meta) {
  const blob = new Blob([bytes], { type: 'application/pdf' });
  outputs.push({ name, blob });
  const li = document.createElement('li');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.textContent = name;
  const span = document.createElement('span');
  span.className = 'meta';
  span.textContent = meta;
  li.append(a, span);
  resultList.appendChild(li);
  resultsBox.hidden = false;
}

function clearResults() {
  for (const a of resultList.querySelectorAll('a')) URL.revokeObjectURL(a.href);
  resultList.innerHTML = '';
  outputs = [];
  resultsBox.hidden = true;
}

$('download-all').addEventListener('click', async () => {
  for (const a of resultList.querySelectorAll('a')) {
    a.click();
    await new Promise(r => setTimeout(r, 400));   // browsers drop rapid-fire downloads
  }
});

// -------------------------------------------------------------- processing

runBtn.addEventListener('click', async () => {
  const late = mode() === 'late';
  let nextBin = late ? lateStartNumber() : null;
  const firstBin = nextBin;

  runBtn.disabled = true;
  clearResults();
  log('');
  log('='.repeat(60), 'head');
  log(`Processing ${selected.length} file(s) – ${late ? `late orders starting at bin ${nextBin}` : 'regular picklists'}`, 'head');
  log(`Started: ${new Date().toLocaleString()}`);
  log('='.repeat(60), 'head');

  let overlayBytes;
  try {
    overlayBytes = await loadOverlayBytes(OVERLAY_FILES);
  } catch (e) {
    log(`ERROR: ${e.message}`, 'err');
    updateRunState();
    return;
  }

  let ok = 0, failed = 0, recipients = 0;
  const finished = [];

  for (const [i, file] of selected.entries()) {
    log('');
    log(`[${i + 1}/${selected.length}] ${file.name}`, 'head');
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const res = await processPicklist(bytes, file.name, {
        overlayBytes,
        startNumber: late ? nextBin : null,
        log: (m, cls) => log('  ' + m, cls),
      });
      const first = res.pairs[0].binNumber;
      const last = res.pairs[res.pairs.length - 1].binNumber;
      if (res.dropoff) log(`  Drop-off location: ${res.dropoff}`);
      log(`  Found ${res.pairs.length} order(s) – bins ${first} to ${last}`);
      for (const p of res.pairs) {
        log(`    Bin ${String(p.binNumber).padStart(3)}  pages ${p.page1Index + 1}-${p.page2Index + 1}  ${p.recipientName || '(name not found)'}`);
      }
      addResult(res.outputName, res.outputBytes, `${res.pairs.length} orders, bins ${first}–${last}`);
      finished.push(res.outputBytes);
      log(`  [OK] Saved as ${res.outputName}`, 'ok');
      ok++;
      recipients += res.pairs.length;
      if (late) nextBin = last + 1;
    } catch (e) {
      console.error(e);
      log(`  [FAILED] ${e.message}`, 'err');
      failed++;
    }
  }

  if ($('combine').checked && finished.length >= 2) {
    try {
      const name = late ? 'late_orders_combined_with_overlays.pdf' : 'combined_with_overlays.pdf';
      addResult(name, await combinePdfs(finished), `all ${recipients} orders in one file`);
      log('');
      log(`[OK] Combined ${finished.length} files into ${name}`, 'ok');
    } catch (e) {
      log(`ERROR combining files: ${e.message} (the separate files are still available)`, 'err');
    }
  }

  log('');
  log('='.repeat(60), 'head');
  log(`DONE: ${ok} succeeded, ${failed} failed, ${recipients} orders`, failed ? 'err' : 'ok');
  if (late && ok) log(`Bin numbers used: ${firstBin} to ${nextBin - 1}`);
  log('='.repeat(60), 'head');
  updateRunState();
});

log('Ready. Choose picklist PDF file(s) to begin.');
