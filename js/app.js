// Tabs, plus one script per module.

import './ui-folder.js';
import './ui-overlay.js';
import './ui-late.js';
import './ui-rename.js';
import './ui-bulk.js';
import './ui-orders.js';

// Tabs that work with the Excel workbooks show the folder bar.
const NEEDS_EXCEL = new Set(['bulk', 'orders']);

const tabs = [...document.querySelectorAll('.tab')];

function show(name) {
  for (const t of tabs) {
    const on = t.dataset.panel === name;
    t.classList.toggle('active', on);
    t.setAttribute('aria-selected', on);
    const panel = document.getElementById('panel-' + t.dataset.panel);
    if (panel) panel.hidden = !on;
  }
  document.getElementById('folder-bar').hidden = !NEEDS_EXCEL.has(name);
}

for (const t of tabs) {
  t.addEventListener('click', () => {
    if (t.disabled) return;
    show(t.dataset.panel);
    history.replaceState(null, '', '#' + t.dataset.panel);
  });
}

const fromHash = location.hash.slice(1);
show(tabs.some(t => t.dataset.panel === fromHash && !t.disabled) ? fromHash : 'bulk');
