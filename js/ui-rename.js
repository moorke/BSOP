// Page wiring for the Renaming tab: choose picklist PDFs (any names), then
// click Rename Files to add the location prefix to each.

import { renameChosenFiles, alreadyPrefixed } from './rename.js';
import { makeLogger } from './ui-common.js';

const $ = id => document.getElementById(id);
const log = makeLogger($('rename-log'));
const chooseBtn = $('rename-choose');
const runBtn = $('rename-run');
const list = $('rename-file-list');
const note = $('rename-note');

let chosen = [];    // FileSystemFileHandle[]

function showList() {
  list.innerHTML = '';
  for (const h of chosen) {
    const li = document.createElement('li');
    const name = document.createElement('span');
    const info = document.createElement('span');
    name.textContent = h.name;
    info.className = 'size';
    info.textContent = alreadyPrefixed(h.name) ? 'already has a prefix' : '';
    li.append(name, info);
    list.appendChild(li);
  }
  runBtn.disabled = !chosen.length;
}

if (!('showOpenFilePicker' in window)) {
  note.textContent = 'Renaming needs Chrome or Edge. (Finished overlay files still get the location prefix.)';
  chooseBtn.disabled = true;
}

chooseBtn.addEventListener('click', async () => {
  try {
    chosen = await window.showOpenFilePicker({
      id: 'bsop-rename',
      startIn: 'downloads',
      multiple: true,
      types: [{ description: 'PDF files', accept: { 'application/pdf': ['.pdf'] } }],
    });
  } catch (e) {
    if (e.name !== 'AbortError') log(`ERROR: ${e.message}`, 'err');
    return;
  }
  log(`Chosen ${chosen.length} file(s):`);
  chosen.forEach(h => log(`  - ${h.name}`));
  showList();
});

runBtn.addEventListener('click', async () => {
  if (!chosen.length) return;
  runBtn.disabled = true;
  chooseBtn.disabled = true;
  try {
    log('');
    log.rule();
    log(`RENAMING ${chosen.length} FILE(S)`, 'head');
    log.rule();
    const r = await renameChosenFiles(chosen, (m, cls) => log('  ' + m, cls));
    log(`Renamed: ${r.renamed}   Already prefixed: ${r.skipped}   Errors: ${r.failed}`, r.failed ? 'err' : 'ok');
    log.rule();
    // Keep only the files that still need renaming, so "Rename Files" can be clicked again.
    chosen = r.results.filter(x => x.status === 'failed').map(x => x.handle);
  } catch (e) {
    log(`ERROR: ${e.message}`, 'err');
  } finally {
    chooseBtn.disabled = false;
    showList();
  }
});

log('Ready. Click Choose Picklists… to pick the files to rename.');
