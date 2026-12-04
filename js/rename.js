// Renaming: adds the location prefix (e.g. "H_") to the picklist PDFs the
// user chooses, whatever they are called. Files that already start with a
// prefix are left alone. Ported from LateOrders+/rename_file.py.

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

/**
 * Rename the chosen files.
 * @param {import('./workbook-file.js').LinkedFolder} folder  connected folder the files are in
 * @param {FileSystemFileHandle[]} handles                    files chosen by the user
 */
export async function renameChosenFiles(folder, handles, log = () => {}) {
  const result = { total: handles.length, renamed: 0, skipped: 0, failed: 0 };

  for (const h of handles) {
    const name = h.name;
    if (hasPrefix(name.replace(/\.pdf$/i, ''))) {
      result.skipped++;
      log(`⊘ ${name}  (already has a prefix)`);
      continue;
    }
    try {
      // The file must be directly in the connected folder so it can be renamed there.
      const path = await folder.dir.resolve(h);
      if (!path || path.length !== 1) {
        throw new Error(`Not in the "${folder.name}" folder – choose files from that folder, or change the folder`);
      }
      const { prefix, reason } = await prefixForPdf(new Uint8Array(await (await h.getFile()).arrayBuffer()));
      if (!prefix) throw new Error(reason);
      const newName = prefix + name;
      await folder.rename(name, newName);
      result.renamed++;
      log(`✓ ${name}  →  ${newName}`, 'ok');
    } catch (e) {
      result.failed++;
      log(`✗ ${name}  ${e.message}`, 'err');
    }
  }
  return result;
}
