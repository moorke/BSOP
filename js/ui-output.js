// "Save finished files to" folder for the Overlays and Late Orders tabs.
// Chosen once per computer and remembered; finished PDFs are written straight
// into it. Without it (or in browsers that can't), files are downloaded.

import { LinkedFolder, canSaveInPlace } from './workbook-file.js';

export const outputFolder = new LinkedFolder('output-folder');
export { canSaveInPlace };

const bars = [];

function render() {
  for (const { text, btn, bar } of bars) {
    if (!canSaveInPlace) {
      bar.className = 'out-bar';
      text.textContent = 'Finished files will be downloaded (this browser can’t save into a folder – Edge or Chrome can).';
      btn.hidden = true;
    } else if (outputFolder.connected) {
      bar.className = 'out-bar ok';
      text.innerHTML = 'Finished files are saved to the <strong></strong> folder.';
      text.querySelector('strong').textContent = outputFolder.name;
      btn.textContent = 'Change folder…';
      btn.hidden = false;
    } else {
      bar.className = 'out-bar';
      text.textContent = 'Choose a folder for the finished files (one-time setup on this computer). Until then they are downloaded.';
      btn.textContent = 'Choose folder…';
      btn.hidden = false;
    }
  }
}

// Wire one bar: elements with ids p+'out-bar', p+'out-text', p+'out-btn'.
export function setupOutputBar(p) {
  const $ = id => document.getElementById(p + id);
  const entry = { bar: $('out-bar'), text: $('out-text'), btn: $('out-btn') };
  entry.btn.addEventListener('click', async () => {
    try { await outputFolder.pick(); } catch (e) { if (e.name !== 'AbortError') alert(`Could not use that folder: ${e.message}`); return; }
    render();
  });
  bars.push(entry);
  render();
}

export const outputReady = (async () => { await outputFolder.restore(); render(); })();
