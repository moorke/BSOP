// Renaming: adds the location prefix (e.g. "H_") to the picklist PDFs the
// user chooses, whatever they are called. Files that already start with a
// prefix are left alone. Ported from LateOrders+/rename_file.py.
//
// Each chosen file is renamed in place with FileSystemFileHandle.move()
// (Chrome/Edge 111+), so no folder has to be connected.

import { openPdf, readAllPages } from './pdf-text.js';
import { identifyPagePairs, extractDropoffLocation, filenamePrefixFor, hasPrefix } from './overlay.js';

// Location prefix for a PDF: from the pickup location of its first order,
// or from the picklist cover page ("Portland OR STH | Hillsboro OR").
export async function prefixForPdf(bytes) {
  const pdf = await openPdf(bytes);
  let pages;
  try { pages = await readAllPages(pdf); } finally { await pdf.loadingTask.destroy(); }
  const pairs = identifyPagePairs(pages);
  const location = pairs[0]?.pickupLocation || extractDropoffLocation(pages);
  if (!location) return { prefix: '', reason: 'No pickup location found – is this a picklist?' };
  const prefix = filenamePrefixFor(location);
  return prefix ? { prefix, location } : { prefix: '', reason: `No prefix set for "${location}"` };
}

export const alreadyPrefixed = name => hasPrefix(name.replace(/\.pdf$/i, ''));

/**
 * Rename the chosen files.
 * @param {FileSystemFileHandle[]} handles  files chosen by the user
 * @returns {{renamed, skipped, failed, results: {handle, oldName, newName?, status, message?}[]}}
 */
export async function renameChosenFiles(handles, log = () => {}) {
  const out = { renamed: 0, skipped: 0, failed: 0, results: [] };

  // Ask Chrome for permission to change the files first (while this still
  // counts as part of the click).
  const allowed = new Map();
  for (const h of handles) {
    if (alreadyPrefixed(h.name)) continue;
    try {
      const opts = { mode: 'readwrite' };
      allowed.set(h, (await h.queryPermission(opts)) === 'granted' || (await h.requestPermission(opts)) === 'granted');
    } catch {
      allowed.set(h, false);
    }
  }

  for (const h of handles) {
    const oldName = h.name;
    if (alreadyPrefixed(oldName)) {
      out.skipped++;
      out.results.push({ handle: h, oldName, status: 'skipped' });
      log(`⊘ ${oldName}  (already has a prefix)`);
      continue;
    }
    try {
      if (!allowed.get(h)) throw new Error('Permission to rename this file was not given – click Rename Files again and choose Allow');
      if (typeof h.move !== 'function') throw new Error('This browser cannot rename files – use Chrome or Edge');
      const { prefix, reason } = await prefixForPdf(new Uint8Array(await (await h.getFile()).arrayBuffer()));
      if (!prefix) throw new Error(reason);
      const newName = prefix + oldName;
      await h.move(newName);
      out.renamed++;
      out.results.push({ handle: h, oldName, newName, status: 'renamed' });
      log(`✓ ${oldName}  →  ${newName}`, 'ok');
    } catch (e) {
      const message = e.name === 'NoModificationAllowedError'
        ? 'The file is open in another program – close it and try again'
        : e.message;
      out.failed++;
      out.results.push({ handle: h, oldName, status: 'failed', message });
      log(`✗ ${oldName}  ${message}`, 'err');
    }
  }
  return out;
}
