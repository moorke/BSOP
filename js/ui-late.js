// Page wiring for the Late Orders tab: the rename step plus the overlay panel.

import { setupOverlayPanel } from './ui-overlay.js';
import { LinkedFolder, canSaveInPlace } from './workbook-file.js';
import { renameFilesInFolder } from './rename.js';

const $ = id => document.getElementById(id);
const { log } = setupOverlayPanel('late-', true);

const downloads = new LinkedFolder('downloads-folder', { startIn: 'downloads' });
const renameBtn = $('late-rename');
const changeBtn = $('late-rename-folder');
const status = $('late-rename-status');

function render() {
  if (!canSaveInPlace) {
    status.textContent = 'Renaming needs Edge or Chrome. Finished files still get the location prefix.';
    renameBtn.hidden = true;
    changeBtn.hidden = true;
    return;
  }
  if (downloads.connected) {
    status.textContent = `Folder: ${downloads.name}`;
    renameBtn.textContent = 'Rename Files';
    changeBtn.hidden = false;
  } else {
    status.textContent = 'The first time on this computer, choose your Downloads folder.';
    renameBtn.textContent = 'Choose Downloads folder and rename…';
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

renameBtn.addEventListener('click', async () => {
  if (!downloads.connected && !(await pickFolder())) return;
  renameBtn.disabled = true;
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
    renameBtn.disabled = false;
  }
});

(async () => {
  await downloads.restore();
  render();
})();
