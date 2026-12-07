// Page wiring for the Renaming tab:
//   1. picklists folder (connected once per computer, not Downloads itself)
//   2. Choose Picklists… – pick files from that folder (any names); only listed
//   3. Rename Files – adds the location prefix to each

import { LinkedFolder, canSaveInPlace } from './workbook-file.js';
import { renameChosenFiles, alreadyPrefixed } from './rename.js';
import { makeLogger } from './ui-common.js';
import { reportHistory } from './history.js';

const $ = id => document.getElementById(id);
const log = makeLogger($('rename-log'));
const folder = new LinkedFolder('picklists-folder');
const folderBtn = $('rename-folder');
const folderText = $('rename-status');
const chooseBtn = $('rename-choose');
const runBtn = $('rename-run');
const list = $('rename-file-list');

let chosen = [];    // FileSystemFileHandle[]

function render() {
  if (!canSaveInPlace) {
    folderText.textContent = 'Renaming needs Chrome or Edge. (Finished overlay files still get the location prefix.)';
    folderBtn.hidden = true;
    chooseBtn.disabled = true;
    runBtn.disabled = true;
    return;
  }
  folderBtn.hidden = false;
  if (folder.connected) {
    folderText.innerHTML = 'Picklists folder: <strong></strong>';
    folderText.querySelector('strong').textContent = folder.name;
    folderBtn.textContent = 'Change folder…';
  } else {
    folderText.textContent = 'One-time setup on this computer: choose the folder the picklists are saved in. '
      + '(Chrome does not allow renaming inside Downloads itself – use a folder such as C:\\BSOP+\\Picklists.)';
    folderBtn.textContent = 'Choose folder…';
  }
  chooseBtn.disabled = !folder.connected;
  showList();
}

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
  runBtn.disabled = !(chosen.length && folder.connected);
}

folderBtn.addEventListener('click', async () => {
  try {
    await folder.pick();
    chosen = [];
  } catch (e) {
    if (e.name === 'AbortError') return;
    log(`ERROR: ${e.message}`, 'err');
  }
  render();
});

chooseBtn.addEventListener('click', async () => {
  try {
    chosen = await window.showOpenFilePicker({
      startIn: folder.dir,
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
    if (!(await folder.ensurePermission())) {
      log('Permission to rename files in the folder was not given.', 'err');
      return;
    }
    log('');
    log.rule();
    log(`RENAMING ${chosen.length} FILE(S)`, 'head');
    log.rule();
    const r = await renameChosenFiles(folder, chosen, (m, cls) => log('  ' + m, cls));
    log(`Renamed: ${r.renamed}   Already prefixed: ${r.skipped}   Errors: ${r.failed}`, r.failed ? 'err' : 'ok');
    log.rule();
    // Keep only the files that still need renaming, so Rename Files can be clicked again.
    reportHistory(r.results.map(x => ({
      step: 'Rename',
      picklist: x.oldName,
      city: x.location || '',
      result: x.status === 'renamed' ? 'OK' : x.status === 'skipped' ? 'Skipped' : 'Failed',
      details: x.status === 'renamed' ? `renamed to ${x.newName}` : x.status === 'skipped' ? 'already has a prefix' : '',
      error: x.message || '',
    })), log);
    chosen = r.results.filter(x => x.status === 'failed').map(x => x.handle);
  } catch (e) {
    log(`ERROR: ${e.message}`, 'err');
  } finally {
    render();
  }
});

(async () => {
  await folder.restore();
  render();
  log('Ready.');
})();
