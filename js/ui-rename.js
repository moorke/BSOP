// Page wiring for the Renaming tab: adds the location prefix to downloaded
// order*.pdf / picklist*.pdf files in the Downloads folder.

import { LinkedFolder, canSaveInPlace } from './workbook-file.js';
import { renameFilesInFolder } from './rename.js';
import { makeLogger } from './ui-common.js';

const $ = id => document.getElementById(id);
const log = makeLogger($('rename-log'));
const downloads = new LinkedFolder('downloads-folder', { startIn: 'downloads' });
const runBtn = $('rename-run');
const changeBtn = $('rename-folder');
const status = $('rename-status');

function render() {
  if (!canSaveInPlace) {
    status.textContent = 'Renaming needs Edge or Chrome. (Finished overlay files still get the location prefix.)';
    runBtn.disabled = true;
    changeBtn.hidden = true;
    return;
  }
  if (downloads.connected) {
    status.textContent = `Folder: ${downloads.name}`;
    runBtn.textContent = 'Rename Files';
    changeBtn.hidden = false;
  } else {
    status.textContent = 'The first time on this computer, choose your Downloads folder.';
    runBtn.textContent = 'Choose Downloads folder and rename…';
    changeBtn.hidden = true;
  }
}

async function pickFolder() {
  try {
    await downloads.pick();
    return true;
  } catch (e) {
    if (e.name !== 'AbortError') log(`ERROR: ${e.message}`, 'err');
    return false;
  } finally {
    render();
  }
}

changeBtn.addEventListener('click', pickFolder);

runBtn.addEventListener('click', async () => {
  if (!downloads.connected && !(await pickFolder())) return;
  runBtn.disabled = true;
  try {
    if (!(await downloads.ensurePermission())) {
      log('Permission to rename files in the folder was not given.', 'err');
      return;
    }
    log('');
    log.rule();
    log(`RENAMING FILES IN ${downloads.name.toUpperCase()}`, 'head');
    log.rule();
    const r = await renameFilesInFolder(downloads, (m, cls) => log('  ' + m, cls));
    if (!r.total) log("  No 'order*.pdf' or 'picklist*.pdf' files found.");
    log(`Renamed: ${r.renamed}   Already prefixed: ${r.skipped}   Errors: ${r.failed}`, r.failed ? 'err' : 'ok');
    log.rule();
  } catch (e) {
    log(`ERROR: ${e.message}`, 'err');
  } finally {
    runBtn.disabled = false;
  }
});

(async () => {
  await downloads.restore();
  render();
  log('Ready.');
})();
