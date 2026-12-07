// Tabs, plus one script per tab.

import './ui-process.js';
import './ui-late.js';
import './ui-rename.js';
import { historyOn } from './history.js';

if (historyOn) {
  document.getElementById('privacy-note').textContent =
    'Everything is processed on this computer. Picklists and workbooks are never uploaded – '
    + 'only a short processing summary (file names, cities and counts, no recipient names) is sent to the BSOP coordinator.';
}

const tabs = [...document.querySelectorAll('.tab')];

function show(name) {
  for (const t of tabs) {
    const on = t.dataset.panel === name;
    t.classList.toggle('active', on);
    t.setAttribute('aria-selected', on);
    const panel = document.getElementById('panel-' + t.dataset.panel);
    if (panel) panel.hidden = !on;
  }
}

for (const t of tabs) {
  t.addEventListener('click', () => {
    show(t.dataset.panel);
    history.replaceState(null, '', '#' + t.dataset.panel);
  });
}

const fromHash = location.hash.slice(1);
show(tabs.some(t => t.dataset.panel === fromHash) ? fromHash : 'process');
