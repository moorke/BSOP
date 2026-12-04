// Bulk Totals module: reads the Bulk Delivery Order quantities from a
// picklist and writes them into Totals_New.xlsx. Ported from the Python
// modules pdf_extractor.py and excel_writer.py.

import { openPdf, readPage } from './pdf-text.js';
import {
  BULK_SHEET_FOR_LOCATION, BULK_COLUMN_FOR_LOCATION, BULK_PRODUCT_COLUMN,
  BULK_FIRST_PRODUCT_ROW, BULK_TOTAL_ORDERS_ROW, BULK_PRODUCT_NAME_MAPPING,
  BULK_EXPECTED_PRODUCTS, BULK_SKIP_HEADERS, BULK_SKIP_CATEGORIES,
} from './config.js';
import { colLetter } from './xlsx-patch.js';

const NUMBER_RE = /^\d+\.?\d*$/;
const straightQuotes = s => s.replace(/’/g, "'");
const normalize = s => String(s).split(/\s+/).filter(Boolean).join(' ').toLowerCase();

function dropoffFromLine(line) {
  if (!line.includes('STH |')) return null;
  const m = line.match(/STH \|\s*(.*?)\s+(OR|WA)\b/);
  return m ? m[1].trim() : null;
}

/**
 * Extract the Bulk Delivery Order from a picklist.
 * @returns {{items: [string, string][], location, totalOrders}}
 */
export function extractBulkDelivery(pages) {
  const items = [];
  let totalOrders = null;
  const allLines = [];
  let found = false;

  for (let n = 0; n < pages.length; n++) {
    const lines = pages[n].text.split('\n');
    if (!found && lines.length && lines[0].includes('Bulk Delivery Order')) {
      found = true;
      // "Count:" on the page before is the number of orders for this city.
      if (n > 0) {
        for (const pl of pages[n - 1].text.split('\n')) {
          const m = pl.includes('Count:') ? pl.match(/Count:\s*(\S+)/) : null;
          if (m) { totalOrders = m[1]; break; }
        }
      }
    }
    if (found) {
      const firstNonEmpty = lines.find(l => l.trim()) || '';
      if (straightQuotes(firstNonEmpty).includes("Bishop's Order")) break;   // individual orders start
      allLines.push(...lines);
    }
  }
  if (!found) throw new Error("Could not find the 'Bulk Delivery Order' page");

  let location = null;
  for (const line of allLines.slice(0, 5)) {
    location = dropoffFromLine(line);
    if (location) break;
  }

  let inside = false;
  for (const line of allLines) {
    if (straightQuotes(line).includes("Bishop's Order")) break;
    if (line.trim().startsWith('Weight (lb):')) break;               // end of the Bulk Delivery Order
    if (/\bApples\b/.test(line) && /\d+\.?\d*/.test(line)) inside = true;
    if (!inside) continue;
    if (BULK_SKIP_HEADERS.some(h => line.includes(h))) continue;
    if (BULK_SKIP_CATEGORIES.includes(line.trim())) continue;
    if (line.trim().startsWith('Printed on')) continue;

    // item name, weight, unit, qty per unit, QTY ORDERED, qty complete, qty partial
    const parts = line.trim().split(/\s+/);
    if (parts.length < 7) continue;
    const numStart = parts.findIndex(p => NUMBER_RE.test(p));
    if (numStart <= 0 || numStart + 3 >= parts.length) continue;
    const qty = parts[numStart + 3];
    if (!NUMBER_RE.test(qty)) continue;
    items.push([parts.slice(0, numStart).join(' '), qty]);
  }
  return { items, location, totalOrders };
}

/**
 * Write one picklist's quantities into the Totals workbook (in memory).
 * @param {import('./xlsx-patch.js').Workbook} wb
 */
export function writeBulkToWorkbook(wb, { items, location, totalOrders }, log = () => {}) {
  const sheetName = BULK_SHEET_FOR_LOCATION[location];
  const col = BULK_COLUMN_FOR_LOCATION[location];
  if (!sheetName || !col) throw new Error(`Unknown drop-off location "${location}" – add it to js/config.js`);
  const ws = wb.sheet(sheetName);

  const qtyByName = new Map(items.map(([name, q]) => [normalize(name), Math.trunc(Number(q))]));
  const rowSources = new Map();          // Excel row name -> pick-list names that may fill it
  for (const [pdfName, excelNames] of Object.entries(BULK_PRODUCT_NAME_MAPPING)) {
    for (const e of [].concat(excelNames)) {
      const k = normalize(e);
      if (!rowSources.has(k)) rowSources.set(k, []);
      rowSources.get(k).push(normalize(pdfName));
    }
  }
  const expected = new Set(BULK_EXPECTED_PRODUCTS.map(normalize));

  // Clear this location's column first.
  const lastRow = ws.maxRow();
  for (const r of [BULK_TOTAL_ORDERS_ROW, ...Array.from({ length: Math.max(0, lastRow - BULK_FIRST_PRODUCT_ROW + 1) }, (_, i) => BULK_FIRST_PRODUCT_ROW + i)]) {
    if (ws.hasFormula(r, col)) { log(`Left formula in ${colLetter(col)}${r} alone`, 'warn'); continue; }
    ws.clear(r, col);
  }
  if (totalOrders != null && /^\d+$/.test(totalOrders)) ws.setNumber(BULK_TOTAL_ORDERS_ROW, col, Number(totalOrders));

  let matched = 0;
  const missing = [];
  const used = new Set();
  for (let r = BULK_FIRST_PRODUCT_ROW; r <= lastRow; r++) {
    const product = ws.getValue(r, BULK_PRODUCT_COLUMN);
    if (typeof product !== 'string' || !product.trim()) continue;
    const key = normalize(product);
    let hit = qtyByName.has(key) ? key : null;
    if (!hit) hit = (rowSources.get(key) || []).find(k => qtyByName.has(k)) || null;
    if (hit) {
      if (ws.hasFormula(r, col)) continue;
      ws.setNumber(r, col, qtyByName.get(hit));
      used.add(hit);
      matched++;
    } else if (expected.has(key)) {
      missing.push(product);
    }
  }
  const original = new Map(items.map(([name]) => [normalize(name), name]));
  const notWritten = [...qtyByName.keys()].filter(k => !used.has(k)).map(k => original.get(k));

  return { sheetName, column: colLetter(col), matched, missing, notWritten };
}

// Read pages only until the Bulk Delivery Order section is over.
export async function readPicklistBulk(bytes) {
  const pdf = await openPdf(bytes);
  const pages = [];
  let found = false;
  try {
    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await readPage(pdf, i);
      pages.push(page);
      const first = page.text.split('\n')[0] || '';
      if (first.includes('Bulk Delivery Order')) found = true;
      else if (found && straightQuotes(page.text.split('\n').find(l => l.trim()) || '').includes("Bishop's Order")) break;
    }
  } finally {
    await pdf.loadingTask.destroy();
  }
  return extractBulkDelivery(pages);
}
