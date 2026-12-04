// Page wiring for the Overlays & Bin Numbers tab and the Late Orders tab.
// Both apply the same overlays; they differ only in where bin numbers start.

import { OVERLAY_FILES } from './config.js';
import { processPicklist, combinePdfs, loadOverlayBytes } from './overlay.js';
import { makeLogger, setupPdfPicker } from './ui-common.js';
import { bulkDoneFiles, onWeekChange } from './week.js';

/**
 * @param {string}  p     id prefix of the panel's elements ('' or 'late-')
 * @param {boolean} late  late orders: bin numbers start at a typed-in number
 *                        and continue across files
 */
export function setupOverlayPanel(p, late) {
  const $ = id => document.getElementById(p + id);
  const startInput = late ? $('start-number') : null;
  const runBtn = $('run');
  const resultsBox = $('results');
  const resultList = $('result-list');
  const log = makeLogger($('log'));

  const picker = setupPdfPicker({
    drop: $('drop'), input: $('files'), list: $('file-list'), log,
    onChange: () => updateRunState(),
  });

  function startNumber() {
    const n = Number(startInput.value);
    return startInput.value !== '' && Number.isInteger(n) && n > 0 ? n : null;
  }

  function updateRunState() {
    runBtn.disabled = !(picker.files.length > 0 && (!late || startNumber() !== null));
  }
  if (late) startInput.addEventListener('input', updateRunState);

  // Regular overlays: load this week's picklists from Bulk Totals / Orders,
  // unless different files have been chosen here.
  if (!late) {
    onWeekChange(() => {
      const fl = bulkDoneFiles();
      if (fl.length) picker.prefill(fl, "Using this week's picklists (from Bulk Totals and Orders):");
    });
  }

  function addResult(name, bytes, meta) {
    const blob = new Blob([bytes], { type: 'application/pdf' });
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
    resultsBox.hidden = true;
  }

  $('download-all').addEventListener('click', async () => {
    for (const a of resultList.querySelectorAll('a')) {
      a.click();
      await new Promise(r => setTimeout(r, 400));   // browsers drop rapid-fire downloads
    }
  });

  runBtn.addEventListener('click', async () => {
    const files = picker.files;
    let nextBin = late ? startNumber() : null;
    const firstBin = nextBin;

    runBtn.disabled = true;
    clearResults();
    log('');
    log.rule();
    log(`Processing ${files.length} file(s)${late ? ` – late orders starting at bin ${nextBin}` : ''}`, 'head');
    log(`Started: ${new Date().toLocaleString()}`);
    log.rule();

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

    for (const [i, file] of files.entries()) {
      log('');
      log(`[${i + 1}/${files.length}] ${file.name}`, 'head');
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
        for (const pr of res.pairs) {
          log(`    Bin ${String(pr.binNumber).padStart(3)}  pages ${pr.page1Index + 1}-${pr.page2Index + 1}  ${pr.recipientName || '(name not found)'}`);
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
    log.rule();
    log(`DONE: ${ok} succeeded, ${failed} failed, ${recipients} orders`, failed ? 'err' : 'ok');
    if (late && ok) log(`Bin numbers used: ${firstBin} to ${nextBin - 1}`);
    log.rule();
    updateRunState();
  });

  log(late
    ? 'Ready. Choose the late-order PDF file(s) and enter the starting bin number.'
    : 'Ready. Choose picklist PDF file(s) to begin.');
  return { log };
}

setupOverlayPanel('', false);
