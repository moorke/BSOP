// The "Excel Files" folder bar shown on the Bulk Totals and Orders tabs.

import { LinkedFolder, canSaveInPlace } from './workbook-file.js';

export const excelFolder = new LinkedFolder('excel-folder');
export { canSaveInPlace };

const bar = document.getElementById('folder-bar');
const text = document.getElementById('folder-text');
const btn = document.getElementById('folder-btn');
const listeners = [];

export function onFolderChange(fn) { listeners.push(fn); }

function render() {
  if (!canSaveInPlace) {
    bar.className = 'folder-bar warn';
    text.textContent = 'This browser can’t open the Excel Files folder, so you’ll choose the workbook each time and download the updated copy. Edge or Chrome can save straight into the folder.';
    btn.hidden = true;
  } else if (excelFolder.connected) {
    bar.className = 'folder-bar ok';
    text.innerHTML = 'Excel workbooks: <strong></strong> folder';
    text.querySelector('strong').textContent = excelFolder.name;
    btn.textContent = 'Change folder…';
    btn.hidden = false;
  } else {
    bar.className = 'folder-bar warn';
    text.textContent = 'One-time setup on this computer: connect the folder that holds Totals_New.xlsx and the Truck workbooks.';
    btn.textContent = 'Connect Excel Files folder…';
    btn.hidden = false;
  }
  listeners.forEach(fn => fn());
}

btn.addEventListener('click', async () => {
  try {
    await excelFolder.pick();
  } catch (e) {
    if (e.name !== 'AbortError') alert(`Could not connect the folder: ${e.message}`);
    return;
  }
  render();
});

export const folderReady = (async () => {
  await excelFolder.restore();
  render();
})();
