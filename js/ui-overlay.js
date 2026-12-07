// Overlay panel wiring, used by the Late Orders tab (bin numbers start at a
// typed-in number and continue across all files).

import { OVERLAY_FILES } from './config.js';
import { processPicklist, combinePdfs, loadOverlayBytes } from './overlay.js';
import { makeLogger, setupPdfPicker } from './ui-common.js';
import { outputFolder, canSaveInPlace, setupOutputBar } from './ui-output.js';
import { reportHistory } from './history.js';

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
  setupOutputBar(p);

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


  // saved: true when the file was written to the output folder (the link then
  // opens it for viewing/printing instead of downloading it again).
  function addResult(name, bytes, meta, saved) {
    const blob = new Blob([bytes], { type: 'application/pdf' });
    const li = document.createElement('li');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    if (saved) { a.target = '_blank'; a.rel = 'noopener'; a.title = 'Open to view or print'; }
    else { a.download = name; a.classList.add('dl'); }
    a.textContent = name;
    const span = document.createElement('span');
    span.className = 'meta';
    span.textContent = meta;
    li.append(a, span);
    resultList.appendChild(li);
    resultsBox.hidden = false;
  }

  // Save to the output folder if one is connected; otherwise download.
  async function deliver(name, bytes, meta) {
    if (useFolder) {
      try {
        await outputFolder.write(name, bytes, { create: true });
        addResult(name, bytes, `${meta} – saved to ${outputFolder.name}`, true);
        return `Saved to ${outputFolder.name} as ${name}`;
      } catch (e) {
        log(`  ERROR saving ${name}: ${e.message}`, 'err');
      }
    }
    addResult(name, bytes, meta, false);
    return `Ready to download: ${name}`;
  }
  let useFolder = false;

  function clearResults() {
    for (const a of resultList.querySelectorAll('a')) URL.revokeObjectURL(a.href);
    resultList.innerHTML = '';
    resultsBox.hidden = true;
  }


  runBtn.addEventListener('click', async () => {
    const files = picker.files;
    let nextBin = late ? startNumber() : null;
    const firstBin = nextBin;

    runBtn.disabled = true;
    clearResults();
    // Ask for permission to write to the output folder while this is still a click.
    useFolder = false;
    if (canSaveInPlace && outputFolder.connected) {
      try { useFolder = await outputFolder.ensurePermission(); } catch { useFolder = false; }
      if (!useFolder) log('Permission to save into the folder was not given – files will be downloaded instead.', 'err');
    }
    log('');
    log.rule();
    log(`Processing ${files.length} file(s)${late ? ` – late orders starting at bin ${nextBin}` : ''}`, 'head');
    log(`Started: ${new Date().toLocaleString()}`);
    log.rule();

    const STEP = late ? 'Late Orders' : 'Overlays';
    let overlayBytes;
    try {
      overlayBytes = await loadOverlayBytes(OVERLAY_FILES);
    } catch (e) {
      log(`ERROR: ${e.message}`, 'err');
      reportHistory(files.map(f => ({ step: STEP, picklist: f.name, city: '', result: 'Failed', details: '', error: e.message })), log);
      updateRunState();
      return;
    }

    let ok = 0, failed = 0, recipients = 0;
    const finished = [];
    const rows = [];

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
        const where = await deliver(res.outputName, res.outputBytes, `${res.pairs.length} orders, bins ${first}–${last}`);
        finished.push(res.outputBytes);
        log(`  [OK] ${where}`, 'ok');
        rows.push({ step: STEP, picklist: file.name, city: res.dropoff || '', result: 'OK',
                    details: `${res.pairs.length} orders, bins ${first}–${last}, ${where[0].toLowerCase() + where.slice(1)}`, error: '' });
        ok++;
        recipients += res.pairs.length;
        if (late) nextBin = last + 1;
      } catch (e) {
        console.error(e);
        log(`  [FAILED] ${e.message}`, 'err');
        rows.push({ step: STEP, picklist: file.name, city: '', result: 'Failed', details: '', error: e.message });
        failed++;
      }
    }

    if ($('combine').checked && finished.length >= 2) {
      try {
        const name = late ? 'late_orders_combined_with_overlays.pdf' : 'combined_with_overlays.pdf';
        const where = await deliver(name, await combinePdfs(finished), `all ${recipients} orders in one file`);
        log('');
        log(`[OK] Combined ${finished.length} files – ${where}`, 'ok');
      } catch (e) {
        log(`ERROR combining files: ${e.message} (the separate files are still available)`, 'err');
      }
    }

    log('');
    log.rule();
    log(`DONE: ${ok} succeeded, ${failed} failed, ${recipients} orders`, failed ? 'err' : 'ok');
    if (late && ok) log(`Bin numbers used: ${firstBin} to ${nextBin - 1}`);
    log.rule();
    reportHistory(rows, log);
    updateRunState();
  });

  log(late
    ? 'Ready. Choose the late-order PDF file(s) and enter the starting bin number.'
    : 'Ready. Choose picklist PDF file(s) to begin.');
  return { log };
}

