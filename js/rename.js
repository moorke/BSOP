// Renaming: adds the location prefix (e.g. "H_") to the picklist PDFs the
// user chooses, whatever they are called. Files that already start with a
// prefix are left alone. Ported from LateOrders+/rename_file.py.
//
// Chrome only lets a page rename files inside a folder it has been given
// access to, and never inside the Downloads folder itself – so the picklists
// are kept in their own folder (e.g. C:\BSOP+\Picklists), connected once.

import { FILENAME_PREFIX } from './config.js';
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
  return prefix ? { prefix, location: Object.keys(FILENAME_PREFIX).find(n => location.includes(n)) } : { prefix: '', reason: `No prefix set for "${location}"` };
}

export const alreadyPrefixed = name => hasPrefix(name.replace(/\.pdf$/i, ''));

/**
 * Rename the chosen files in the connected picklists folder.
 * @param {import('./workbook-file.js').LinkedFolder} folder
 * @param {FileSystemFileHandle[]} handles  files chosen by the user
 */
export async function renameChosenFiles(folder, handles, log = () => {}) {
  const out = { renamed: 0, skipped: 0, failed: 0, results: [] };
  for (const h of handles) {
    const oldName = h.name;
    if (alreadyPrefixed(oldName)) {
      out.skipped++;
      out.results.push({ handle: h, oldName, status: 'skipped' });
      log(`⊘ ${oldName}  (already has a prefix)`);
      continue;
    }
    try {
      const path = await folder.dir.resolve(h);
      if (!path || path.length !== 1) {
        throw new Error(`Not in the "${folder.name}" folder – choose picklists from that folder`);
      }
      const { prefix, reason, location } = await prefixForPdf(new Uint8Array(await (await h.getFile()).arrayBuffer()));
      if (!prefix) throw new Error(reason);
      const newName = prefix + oldName;
      await folder.rename(oldName, newName);
      out.renamed++;
      out.results.push({ handle: h, oldName, newName, location, status: 'renamed' });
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
