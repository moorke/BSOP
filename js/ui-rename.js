// Page wiring for the Renaming tab: the user chooses picklist PDFs and the
// location prefix is added to each name.

import { LinkedFolder, canSaveInPlace } from './workbook-file.js';
import { renameChosenFiles } from './rename.js';
import { makeLogger } from './ui-common.js';

const $ = id => document.getElementById(id);
const log = makeLogger($('rename-log'));
const folder = new LinkedFolder('downloads-folder', { startIn: 'downloads' });
const runBtn = $('rename-run');
const folderBtn = $('rename-folder');
const status = $('rename-status');

function render() {
  if (!canSaveInPlace) {
    status.textContent = 'Renaming needs Chrome or Edge. (Finished overlay files still get the location prefix.)';
    runBtn.disabled = true;
    folderBtn.hidden = true;
    return;
  }
  folderBtn.hidden = false;
  if (folder.connected) {
    status.innerHTML = 'Files are renamed in the <strong></strong> folder.';
    status.querySelector('strong').textContent = folder.name;
    folderBtn.textContent = 'Change folder…';
    runBtn.disabled = false;
  } else {
    status.textContent = 'One-time setup on this computer: choose the folder the picklists are downloaded to (usually Downloads).';
    folderBtn.textContent = 'Choose folder…';
    runBtn.disabled = true;
  }
}

folderBtn.addEventListener('click', async () => {
  try {
    await folder.pick();
  } catch (e) {
    if (e.name !== 'AbortError') log(`ERROR: ${e.message}`, 'err');
  }
  render();
});

runBtn.addEventListener('click', async () => {
  let handles;
  try {
    if (!(await folder.ensurePermission())) {
      log('Permission to rename files in the folder was not given.', 'err');
      return;
    }
    handles = await window.showOpenFilePicker({
      multiple: true,
      startIn: folder.dir,
      types: [{ description: 'PDF files', accept: { 'application/pdf': ['.pdf'] } }],
    });
  } catch (e) {
    if (e.name !== 'AbortError') log(`ERROR: ${e.message}`, 'err');
    return;
  }

  runBtn.disabled = true;
  try {
    log('');
    log.rule();
    log(`RENAMING ${handles.length} FILE(S)`, 'head');
    log.rule();
    const r = await renameChosenFiles(folder, handles, (m, cls) => log('  ' + m, cls));
    log(`Renamed: ${r.renamed}   Already prefixed: ${r.skipped}   Errors: ${r.failed}`, r.failed ? 'err' : 'ok');
    log.rule();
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
