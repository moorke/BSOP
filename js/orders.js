// Orders module: reads each recipient's order from a picklist and writes one
// row per recipient into the location's sheet of the Truck workbook.
// Ported from BSOP+/3-Orders (bishops_extractor.py, bishops_excel_writer.py).
//
// Items are read by word position: each order page has three column groups of
// Item | Size | Qty Ordered | Qty Filled, found from the "Ordered"/"Filled"
// headings. Bold rows are section headings.

import { openPdf, readAllPages } from './pdf-text.js';
import { colLetter } from './xlsx-patch.js';
import {
  ORDERS_WORKBOOK_FOR_LOCATION, ORDERS_HEADER_ROW, ORDERS_FIRST_ROW, ORDERS_LAST_ROW,
  ORDERS_PRODUCT_NAME_MAPPING, ORDERS_TARGET_CATEGORIES, ORDERS_QTY_ORDERED_HEADERS,
  ORDERS_QTY_FILLED_HEADERS, ORDERS_GRID_END_MARKERS, ORDERS_SIZE_UNIT_WORDS,
  ORDERS_ITEM_CLEANING_PATTERNS,
} from './config.js';

const ORDER_NUMBER_RE = /(?:Order|Orden|Pedido)\s*#\s*(\d{6,})/;
const STH_LOCATION_RE = /STH\s*\|\s*([^\n|]*?)\s*,?\s+(?:OR|WA)\b/;
const FOOTER_RECIPIENT_RE = /^(?:Recipient|Receptor)\s+(.+?)\s+(?:Order|Orden|Pedido)\s*#\s*\d+/m;

const ORDERED = new Set(ORDERS_QTY_ORDERED_HEADERS);
const FILLED = new Set(ORDERS_QTY_FILLED_HEADERS);
const SIZE_WORDS = new Set(ORDERS_SIZE_UNIT_WORDS);
const HEADER_WORDS = new Set([...ORDERED, ...FILLED, 'Qty', 'Cant.', 'Cantidad']);

// ------------------------------------------------------------ word helpers

function groupLines(words, tolerance = 2.0) {
  const lines = [];
  const sorted = [...words].sort((a, b) => (a.top - b.top) || (a.x0 - b.x0));
  for (const w of sorted) {
    const last = lines[lines.length - 1];
    if (last && Math.abs(last.top - w.top) < tolerance) last.words.push(w);
    else lines.push({ top: w.top, words: [w] });
  }
  for (const l of lines) l.words.sort((a, b) => a.x0 - b.x0);
  return lines;
}

const isBold = w => (w.fontname || '').toLowerCase().includes('bold');
const lineText = ws => ws.map(w => w.text).join(' ');

// Text printed directly below a header label such as "Recipient".
function fieldValue(words, labelTokens, maxTop = null) {
  const n = labelTokens.length;
  const want = labelTokens.map(t => t.toLowerCase());
  for (const line of groupLines(words)) {
    if (maxTop !== null && line.top > maxTop) break;
    const ws = line.words;
    for (let i = 0; i + n <= ws.length; i++) {
      if (ws.slice(i, i + n).some((w, k) => w.text.toLowerCase() !== want[k])) continue;
      const label = ws.slice(i, i + n);
      if (i + n < ws.length && ws[i + n].x0 - label[n - 1].x1 < 6) continue;   // longer label
      if (i > 0 && label[0].x0 - ws[i - 1].x1 < 6) continue;
      const left = label[0].x0 - 3;
      const right = i + n < ws.length ? ws[i + n].x0 - 1 : null;
      const bottom = Math.max(...label.map(w => w.bottom));
      const below = words.filter(w => bottom - 1 < w.top && w.top < bottom + 20 && w.x0 >= left
        && (right === null || w.x0 < right));
      if (!below.length) return null;
      return lineText(groupLines(below)[0].words).trim();
    }
  }
  return null;
}

// ---------------------------------------------------- recipient and location

function extractRecipient(page, orderText) {
  const lines = page.text.split('\n');
  let recipient = 'Unknown';
  let ward = 'Unknown';

  // 1. "Last, First" as the very first line (earlier variant)
  if (lines.length) {
    const first = lines[0].trim();
    if (first.includes(',') && !first.includes('Order #')) {
      let name;
      const ms = first.match(/\s{2,}/);
      if (ms) name = first.slice(0, ms.index).trim();
      else if (first.includes('|')) name = first.split('|')[0].trim().replace(/\s+\w+\s+\w+\s+Stake\s*$/, '').trim();
      else name = first;
      name = name.replace(/\s+\d+\s*$/, '').trim();
      if (name.includes(',') && name.length > 3) recipient = name;
    }
  }
  // 2. Value under the "Recipient" label
  if (recipient === 'Unknown') {
    for (const label of [['Recipient'], ['Receptor']]) {
      let v = fieldValue(page.fontWords, label, page.height * 0.4);
      if (v) {
        v = v.replace(/\s+\d+\s*$/, '').trim();     // trailing household count
        if (v) { recipient = v; break; }
      }
    }
  }
  // 3. New-format footer "Recipient <name>  Order #<number>"
  if (recipient === 'Unknown' && orderText) {
    const m = orderText.match(FOOTER_RECIPIENT_RE);
    if (m) recipient = m[1].trim();
  }
  // 4. Line after "Recipient ... # in household" (old format)
  if (recipient === 'Unknown') {
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i];
      if ((l.includes('Recipient') || l.includes('Receptor')) && (l.includes('# in household') || l.includes('Número de per...'))
          && i + 1 < lines.length) {
        const name = lines[i + 1].trim().replace(/\s+\d+\s*$/, '').trim();
        if (name) { recipient = name; break; }
      }
    }
  }

  // Ward: second line of the page
  if (lines.length > 1) {
    const wl = lines[1].trim();
    let m = wl.match(/^(.+?)\s+Ward\b/);
    if (m) ward = m[1].trim();
    else if ((m = wl.match(/^(.+?)\s+\(Spanish\)/))) ward = m[1].trim() + ' (Spanish)';
    else {
      const fl = (lines[0] || '').trim();
      if (fl.includes('|')) {
        const parts = fl.split('|');
        if (parts.length > 1) ward = parts[1].trim();
      }
    }
  }
  return { recipient, ward };
}

function normalizeLocation(raw) {
  if (!raw) return null;
  const value = raw.trim().replace(/\s*,?\s+(OR|WA)\s*$/, '').trim();
  const squash = s => s.toLowerCase().replace(/[^a-z]/g, '');
  for (const key of Object.keys(ORDERS_WORKBOOK_FOR_LOCATION)) {
    if (squash(key) === squash(value)) return key;
  }
  return value || null;
}

function extractDropoff(pages, firstOrderIdx) {
  const m = pages[0].text.match(STH_LOCATION_RE);
  if (m) return normalizeLocation(m[1]);
  if (firstOrderIdx != null) {
    const p = pages[firstOrderIdx];
    const v = fieldValue(p.fontWords, ['Pickup', 'Location'], p.height * 0.5);
    if (v) return normalizeLocation(v);
    const m2 = p.text.match(STH_LOCATION_RE);
    if (m2) return normalizeLocation(m2[1]);
  }
  return null;
}

// ------------------------------------------------------------- item grid

const isSizeToken = t => SIZE_WORDS.has(t) || /^\d+(\.\d+)?$/.test(t);

function splitNameSize(tokens) {
  let i = tokens.length;
  while (i > 1 && isSizeToken(tokens[i - 1])) i--;
  return [tokens.slice(0, i), tokens.slice(i)];
}

// True when an item's text wraps to the next line (size cut mid-way).
function sizeIncomplete(descWords) {
  if (!descWords || !descWords.length) return false;
  const [, size] = splitNameSize(descWords.map(w => w.text));
  if (!size.length) return true;
  if (size.length === 1 && /^[\d.]+$/.test(size[0])) return true;
  return size[size.length - 1] === 'fl';
}

function matchCategory(heading) {
  const text = heading.split(/\s+/).filter(Boolean).join(' ').toUpperCase();
  for (const c of ORDERS_TARGET_CATEGORIES) if (text === c.toUpperCase()) return c;
  for (const c of ORDERS_TARGET_CATEGORIES) if (text.startsWith(c.toUpperCase())) return c;
  if (text.endsWith('...')) {
    const stem = text.slice(0, -3).trim();
    for (const c of ORDERS_TARGET_CATEGORIES) if (c.toUpperCase().startsWith(stem)) return c;
  }
  return null;
}

function findQtyColumns(words, pageWidth) {
  let ordered = words.filter(w => ORDERED.has(w.text)).sort((a, b) => a.x0 - b.x0);
  if (!ordered.length) return null;
  const rowTop = ordered[0].top;
  ordered = ordered.filter(w => Math.abs(w.top - rowTop) < 2);
  const filled = words.filter(w => FILLED.has(w.text) && Math.abs(w.top - rowTop) < 2).sort((a, b) => a.x0 - b.x0);
  const columns = [];
  let left = 0;
  for (const o of ordered) {
    const f = filled.find(f => f.x0 > o.x1 - 1);
    const right = (f ? f.x1 : o.x1 + (o.x1 - o.x0)) + 3;
    columns.push({ left, qtyLeft: o.x0 - 3, filledLeft: f ? f.x0 - 2 : right, right });
    left = right;
  }
  columns[columns.length - 1].right = pageWidth;
  return { columns, headerTop: rowTop };
}

function gridBottom(lines, fallback) {
  for (const l of lines) {
    const t = lineText(l.words);
    if (ORDERS_GRID_END_MARKERS.some(m => t.startsWith(m))) return l.top - 1;
  }
  return fallback;
}

function parseColumn(colWords, column) {
  const rows = [];
  for (const line of groupLines(colWords)) {
    const ws = line.words;
    if (['(continued)', '(continuación)', '(continuacion)'].includes(ws[0].text)) continue;
    rows.push({
      top: line.top,
      desc: ws.filter(w => w.x0 < column.qtyLeft),
      qty: ws.filter(w => column.qtyLeft <= w.x0 && w.x0 < column.filledLeft).map(w => w.text),
      bold: ws.every(isBold),
    });
  }
  // Merge item names that wrap onto a second line.
  const merged = [];
  for (const r of rows) {
    const prev = merged[merged.length - 1];
    const continues = prev && !r.bold && !prev.bold && r.top - prev.lastTop < 15
      && (!r.desc.length || sizeIncomplete(prev.parts.length ? prev.parts[prev.parts.length - 1] : []));
    if (continues) {
      if (r.desc.length) prev.parts.push(r.desc);
      prev.qty.push(...r.qty);
      prev.lastTop = r.top;
    } else {
      merged.push({ parts: r.desc.length ? [r.desc] : [], qty: [...r.qty], bold: r.bold, lastTop: r.top });
    }
  }
  return merged;
}

function cleanItemName(text) {
  let s = text;
  for (const re of ORDERS_ITEM_CLEANING_PATTERNS) s = s.replace(re, '');
  return s.trim();
}

function extractItems(pages) {
  const items = [];
  let layout = null;
  let category = null;

  for (const page of pages) {
    const words = page.fontWords;
    const found = findQtyColumns(words, page.width);
    let regionTop;
    if (found) { layout = found; regionTop = found.headerTop - 12; }
    else if (layout) regionTop = 0;          // new-format page 2: grid starts at the top
    else continue;

    const lines = groupLines(words);
    const regionBottom = gridBottom(lines.filter(l => l.top > regionTop), page.height);

    for (const column of layout.columns) {
      const colWords = words.filter(w => column.left <= w.x0 && w.x0 < column.right
        && regionTop <= w.top && w.top < regionBottom
        && !(HEADER_WORDS.has(w.text) && Math.abs(w.top - layout.headerTop) < 12 && found));
      if (!colWords.length) continue;

      for (const row of parseColumn(colWords, column)) {
        const parts = row.parts.filter(p => p.length);
        if (!parts.length) continue;
        if (row.bold) {
          category = matchCategory(parts.flat().map(w => w.text).join(' '));
          continue;
        }
        if (!category) continue;
        const nameTokens = [];
        for (const p of parts) nameTokens.push(...splitNameSize(p.map(w => w.text))[0]);
        const item = cleanItemName(nameTokens.join(' '));
        if (!item || item.length < 2) continue;
        items.push({ category, item, qty: row.qty.join('').trim() });
      }
    }
  }
  return { items, parsedOk: layout !== null };
}

// ------------------------------------------------------------------ public

/**
 * Read all orders from a picklist.
 * @returns {{location, orders: {recipient, ward, items, pages, orderNumber}[]}}
 */
export async function readPicklistOrders(bytes) {
  const pdf = await openPdf(bytes);
  let pages;
  try { pages = await readAllPages(pdf, null, { fonts: true }); } finally { await pdf.loadingTask.destroy(); }

  // Group pages by the "Order #" printed on every order page.
  const groups = [];
  pages.forEach((p, i) => {
    const m = p.text.match(ORDER_NUMBER_RE);
    if (!m) return;
    const last = groups[groups.length - 1];
    if (last && last.number === m[1] && last.idxs[last.idxs.length - 1] === i - 1) last.idxs.push(i);
    else groups.push({ number: m[1], idxs: [i] });
  });
  if (!groups.length) throw new Error("No Bishop's Order pages (with an Order #) found");

  const location = extractDropoff(pages, groups[0].idxs[0]);
  const orders = [];
  for (const g of groups) {
    const ps = g.idxs.map(i => pages[i]);
    const orderText = ps.map(p => p.text).join('\n');
    const { recipient, ward } = extractRecipient(ps[0], orderText);
    const { items, parsedOk } = extractItems(ps);
    if (!parsedOk) throw new Error(`Order #${g.number} (page ${g.idxs[0] + 1}): could not find the "Qty Ordered" columns`);
    if (items.length) orders.push({ recipient, ward, items, pages: [g.idxs[0] + 1, g.idxs[g.idxs.length - 1] + 1], orderNumber: g.number });
  }
  return { location, orders };
}

export function workbookKeyFor(location) {
  return ORDERS_WORKBOOK_FOR_LOCATION[location] || null;
}

function findSheetName(wb, location) {
  const names = wb.sheetNames();
  if (names.includes(location)) return location;
  const squash = s => String(s).split(/\s+/).join('').toLowerCase();
  const hit = names.find(n => squash(n) === squash(location));
  if (!hit) throw new Error(`No sheet for "${location}" in the workbook`);
  return hit;
}

/**
 * Write the orders into the location's sheet (in memory).
 * @param {import('./xlsx-patch.js').Workbook} wb
 */
export function writeOrdersToWorkbook(wb, location, orders) {
  const sheetName = findSheetName(wb, location);
  const ws = wb.sheet(sheetName);

  const header = ws.rowValues(ORDERS_HEADER_ROW);
  const cols = [...header.keys()].sort((a, b) => a - b);
  const columnFor = new Map();             // heading -> column (last one wins, as in the Python version)
  for (const c of cols) {
    const v = header.get(c);
    if (v !== null && v !== '' && v !== false) columnFor.set(v, c);
  }

  // Clear from "Name" to the last heading before the second "#" (bin numbers).
  const nameCol = cols.find(c => String(header.get(c) ?? '').trim() === 'Name');
  if (!nameCol) throw new Error(`No "Name" heading in row ${ORDERS_HEADER_ROW} of "${sheetName}"`);
  let lastCol = nameCol;
  for (let c = nameCol + 1; c <= Math.max(...cols); c++) {
    const v = header.get(c);
    if (v != null && String(v).trim() === '#') break;
    if (v != null && v !== '') lastCol = c;
  }
  for (let r = ORDERS_FIRST_ROW; r <= ORDERS_LAST_ROW; r++) {
    for (let c = nameCol; c <= lastCol; c++) if (!ws.hasFormula(r, c)) ws.clear(r, c);
  }

  // Ward column: the "Ward" heading, or – on sheets where that heading cell is
  // blank (e.g. Salem, CedarMill) – the blank column right after "Name".
  let wardCol = columnFor.get('Ward') ?? null;
  if (wardCol === null) {
    const next = header.get(nameCol + 1);
    if (next == null || String(next).trim() === '') wardCol = nameCol + 1;
  }

  const notInSheet = new Set();
  let row = ORDERS_FIRST_ROW;
  for (const o of orders) {
    if (row > ORDERS_LAST_ROW) throw new Error(`More than ${ORDERS_LAST_ROW - ORDERS_FIRST_ROW + 1} orders – the sheet has no more rows`);
    if (columnFor.has('Name')) ws.setString(row, columnFor.get('Name'), o.recipient);
    if (wardCol !== null) ws.setString(row, wardCol, o.ward);
    for (const it of o.items) {
      const heading = ORDERS_PRODUCT_NAME_MAPPING[it.item] ?? it.item;
      if (!columnFor.has(heading)) { notInSheet.add(heading); continue; }
      const col = columnFor.get(heading);
      if (it.qty === '') ws.clear(row, col);
      else if (/^\d+$/.test(it.qty)) ws.setNumber(row, col, Number(it.qty));
      else ws.setString(row, col, it.qty);
    }
    row++;
  }
  return {
    sheetName,
    wardColumn: wardCol !== null ? colLetter(wardCol) : null,
    rows: `${ORDERS_FIRST_ROW}–${row - 1}`,
    cleared: `${colLetter(nameCol)}${ORDERS_FIRST_ROW}:${colLetter(lastCol)}${ORDERS_LAST_ROW}`,
    notInSheet: [...notInSheet],
  };
}
