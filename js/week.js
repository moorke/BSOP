// This week's picklists, shared between tabs.
// Bulk Totals records the picklists it processed; Orders then uses the same
// files without asking for them again. (Kept in memory only: after the page
// is reloaded, Bulk Totals is run again first.)

const listeners = [];
let bulkFiles = [];        // File objects Bulk Totals processed successfully

export function onWeekChange(fn) { listeners.push(fn); }
const notify = () => listeners.forEach(fn => fn());

export function setBulkDone(files) { bulkFiles = [...files]; notify(); }
export function clearBulkDone() { if (bulkFiles.length) { bulkFiles = []; notify(); } }
export function bulkDoneFiles() { return bulkFiles; }

// Ask the page to switch tabs (handled in app.js).
export function showTab(name) {
  window.dispatchEvent(new CustomEvent('bsop:show-tab', { detail: name }));
}
