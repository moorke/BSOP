// Tabs, plus one script per module.

import './ui-overlay.js';
import './ui-bulk.js';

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
    if (t.disabled) return;
    show(t.dataset.panel);
    history.replaceState(null, '', '#' + t.dataset.panel);
  });
}

const fromHash = location.hash.slice(1);
show(tabs.some(t => t.dataset.panel === fromHash && !t.disabled) ? fromHash : 'overlay');
