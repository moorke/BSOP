// Late Orders "Rename Files" step: adds the location prefix (e.g. "H_") to
// order*.pdf and picklist*.pdf files in the Downloads folder.
// Ported from LateOrders+/rename_file.py.

import { openPdf, readAllPages } from './pdf-text.js';
import { identifyPagePairs, filenamePrefixFor, hasPrefix } from './overlay.js';

export const RENAME_PATTERNS = [/^order.*\.pdf$/i, /^picklist.*\.pdf$/i];

// Location prefix for a PDF, from the pickup location of its first order.
export async function prefixForPdf(bytes) {
  const pdf = await openPdf(bytes);
  let pages;
  try { pages = await readAllPages(pdf); } finally { await pdf.loadingTask.destroy(); }
  const pairs = identifyPagePairs(pages);
  if (!pairs.length) return { prefix: '', reason: "No Bishop's Order pages found" };
  const location = pairs[0].pickupLocation;
  if (!location) return { prefix: '', reason: 'No pickup location found' };
  const prefix = filenamePrefixFor(location);
  return prefix ? { prefix, location } : { prefix: '', reason: `No prefix set for "${location}"` };
}

/**
 * Rename matching files in a connected folder.
 * @param {import('./workbook-file.js').LinkedFolder} folder
 * @returns {{total, renamed, skipped, failed, details: {file, status, message, newName?}[]}}
 */
export async function renameFilesInFolder(folder, log = () => {}) {
  const names = (await folder.fileNames()).filter(n => RENAME_PATTERNS.some(re => re.test(n)));
  const result = { total: names.length, renamed: 0, skipped: 0, failed: 0, details: [] };

  for (const name of names) {
    const stem = name.replace(/\.pdf$/i, '');
    if (hasPrefix(stem)) {
      result.skipped++;
      result.details.push({ file: name, status: 'skipped', message: 'Already has prefix' });
      log(`⊘ ${name}  (already has a prefix)`);
      continue;
    }
    try {
      const { prefix, reason } = await prefixForPdf(await folder.read(name));
      if (!prefix) throw new Error(`Could not determine prefix: ${reason}`);
      const newName = prefix + name;
      await folder.rename(name, newName);
      result.renamed++;
      result.details.push({ file: name, status: 'success', newName });
      log(`✓ ${name}  →  ${newName}`, 'ok');
    } catch (e) {
      result.failed++;
      result.details.push({ file: name, status: 'failed', message: e.message });
      log(`✗ ${name}  ${e.message}`, 'err');
    }
  }
  return result;
}
