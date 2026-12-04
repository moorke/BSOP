// Overlay module: finds each recipient's two order pages, then stamps the
// form overlays and bin number on them. Ported from the Python modules
// overlay_page_identifier.py, overlay_bin_mapper.py and overlay_applier.py.

import { PDFDocument, StandardFonts, degrees, rgb } from '../vendor/pdf-lib.esm.min.js';
import { openPdf, readAllPages } from './pdf-text.js';
import {
  BIN_NUMBER_MAP, FILENAME_PREFIX, BIN_NUMBER_POSITIONS,
  NEW_FORMAT_OVERLAY_PLACEMENT, NEW_FORMAT_BIN_NUMBER_POSITIONS, OUTPUT_SUFFIX,
} from './config.js';

const ORDER_NUMBER_RE = /(?:Order|Orden|Pedido)\s*#\s*(\d{6,})/;
const FOOTER_RECIPIENT_RE = /^(?:Recipient|Receptor)\s+(.+?)\s+(?:Order|Orden|Pedido)\s*#\s*\d+/m;
const STH_LOCATION_RE = /STH\s*\|\s*([^\n|]*?)\s*,?\s+(?:OR|WA)\b/;

const FONT_MAP = {
  'Helvetica': StandardFonts.Helvetica,
  'Helvetica-Bold': StandardFonts.HelveticaBold,
  'Helvetica-Oblique': StandardFonts.HelveticaOblique,
  'Helvetica-BoldOblique': StandardFonts.HelveticaBoldOblique,
  'Times-Roman': StandardFonts.TimesRoman,
  'Times-Bold': StandardFonts.TimesRomanBold,
  'Times-Italic': StandardFonts.TimesRomanItalic,
  'Times-BoldItalic': StandardFonts.TimesRomanBoldItalic,
  'Courier': StandardFonts.Courier,
  'Courier-Bold': StandardFonts.CourierBold,
  'Courier-Oblique': StandardFonts.CourierOblique,
  'Courier-BoldOblique': StandardFonts.CourierBoldOblique,
};

const escapeRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// ---------------------------------------------------------------- page tests

export function isBishopOrderPage(text) {
  if (!text) return false;
  const u = text.toUpperCase();
  const hasTitle = (u.includes('BISHOP') && u.includes('ORDER FOR FOOD')) || u.includes('PEDIDO DEL OBISPO');
  return hasTitle || ORDER_NUMBER_RE.test(text);
}

export function getOrderNumber(text) {
  const m = text ? text.match(ORDER_NUMBER_RE) : null;
  return m ? m[1] : null;
}

// 'OLD' (to Mar 2026) or 'NEW' (Dec 2026) order sheet, from page 1 text.
export function detectOrderFormat(text) {
  if (!text) return 'OLD';
  if (text.includes('Storehouse | Pickup location') ||
      text.includes('Almacén | Lugar de recogida') ||
      /Page \d+ of \d+/.test(text)) return 'OLD';
  return 'NEW';
}

function identifyPageType(text) {
  if (!text) return null;
  const u = text.toUpperCase();
  if (u.includes('CANNED MEATS') || u.includes('CARNES ENLATADAS')) return 'PAGE_1';
  if (u.includes('BABY PRODUCTS') || u.includes('PRODUCTOS DE BEBÉS') || u.includes('PRODUCTOS DE BEBES')) return 'PAGE_2';
  return null;
}

// Text printed directly below a header label (e.g. "Recipient"), bounded on
// the right by the next label on the same line. Used for the new format.
function fieldValueFromWords(page, labelTokens) {
  const words = page.words;
  const n = labelTokens.length;
  const want = labelTokens.map(t => t.toLowerCase());
  const sorted = [...words].sort((a, b) => (Math.round(a.top) - Math.round(b.top)) || (a.x0 - b.x0));
  for (let i = 0; i + n <= sorted.length; i++) {
    const seq = sorted.slice(i, i + n);
    if (seq.some((w, k) => w.text.toLowerCase() !== want[k])) continue;
    if (seq.some(w => Math.abs(w.top - seq[0].top) > 2)) continue;
    const sameLine = words.filter(w => Math.abs(w.top - seq[0].top) < 2).sort((a, b) => a.x0 - b.x0);
    const iFirst = sameLine.indexOf(seq[0]);
    const iLast = sameLine.indexOf(seq[n - 1]);
    const before = iFirst > 0 ? sameLine[iFirst - 1] : null;
    const after = iLast + 1 < sameLine.length ? sameLine[iLast + 1] : null;
    // Skip longer labels ("Pickup Location Address", "Storehouse | Pickup location")
    if (after && after.x0 - seq[n - 1].x1 < 6) continue;
    if (before && seq[0].x0 - before.x1 < 6) continue;
    const left = seq[0].x0 - 3;
    const right = after ? after.x0 - 1 : page.width;
    const bottom = Math.max(...seq.map(w => w.bottom));
    const below = words
      .filter(w => bottom - 1 < w.top && w.top < bottom + 20 && left <= w.x0 && w.x0 < right)
      .sort((a, b) => (Math.round(a.top) - Math.round(b.top)) || (a.x0 - b.x0));
    if (!below.length) return null;
    const firstTop = below[0].top;
    return below.filter(w => Math.abs(w.top - firstTop) < 2).map(w => w.text).join(' ').trim();
  }
  return null;
}

function extractRecipientName(page, orderText) {
  const value = fieldValueFromWords(page, ['Recipient']) || fieldValueFromWords(page, ['Receptor']);
  if (value) return value.replace(/\s+\d+\s*$/, '').trim();          // drop household count
  if (orderText) {
    const m = orderText.match(FOOTER_RECIPIENT_RE);
    if (m) return m[1].trim();
  }
  const lines = page.text.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i].trim();
    if ((l.startsWith('Recipient') || l.startsWith('Receptor')) && i + 1 < lines.length) {
      return lines[i + 1].trim().replace(/\s+\d+\s*$/, '').trim();
    }
  }
  return null;
}

function extractPickupLocation(page) {
  const lines = page.text.split('\n');
  for (let i = 0; i < lines.length; i++) {
    if ((lines[i].includes('Storehouse | Pickup location') || lines[i].includes('Almacén | Lugar de recogida'))
        && i + 1 < lines.length) return lines[i + 1].trim();
  }
  const pickup = fieldValueFromWords(page, ['Pickup', 'Location']);
  const store = fieldValueFromWords(page, ['Store']);
  if (pickup) return store ? `${store} | ${pickup}` : pickup;
  return null;
}

// ------------------------------------------------------------- page pairing

function pairsByOrderNumber(pages, log) {
  const groups = [];                       // [{number, idxs}]
  pages.forEach((p, i) => {
    const number = getOrderNumber(p.text);
    if (!number || !isBishopOrderPage(p.text)) return;
    const last = groups[groups.length - 1];
    if (last && last.number === number && last.idxs[last.idxs.length - 1] === i - 1) last.idxs.push(i);
    else groups.push({ number, idxs: [i] });
  });

  const pairs = [];
  for (const { number, idxs } of groups) {
    if (idxs.length < 2) {
      log(`WARNING: Order #${number} has only 1 page (page ${idxs[0] + 1}) - skipped`, 'warn');
      continue;
    }
    if (idxs.length > 2) {
      log(`WARNING: Order #${number} has ${idxs.length} pages - using pages ${idxs[0] + 1} and ${idxs[1] + 1}`, 'warn');
    }
    const [p1, p2] = idxs;
    const page1 = pages[p1];
    pairs.push({
      recipientName: extractRecipientName(page1, page1.text + '\n' + pages[p2].text),
      pickupLocation: extractPickupLocation(page1),
      page1Index: p1,
      page2Index: p2,
      orderNumber: number,
      format: detectOrderFormat(page1.text),
    });
  }
  return pairs;
}

// Original method: CANNED MEATS = page 1, BABY PRODUCTS = page 2.
function pairsBySectionMarkers(pages, log) {
  const pairs = [];
  let current = null;
  pages.forEach((p, i) => {
    if (!p.text || !isBishopOrderPage(p.text)) return;
    const type = identifyPageType(p.text);
    if (type === 'PAGE_1') {
      if (current) log(`WARNING: Incomplete pair found before page ${i + 1}`, 'warn');
      current = {
        recipientName: extractRecipientName(p, null),
        pickupLocation: extractPickupLocation(p),
        page1Index: i,
        page2Index: null,
        orderNumber: getOrderNumber(p.text),
        format: detectOrderFormat(p.text),
      };
    } else if (type === 'PAGE_2') {
      if (current) { current.page2Index = i; pairs.push(current); current = null; }
      else log(`WARNING: Found page 2 at page ${i + 1} without a matching page 1`, 'warn');
    }
  });
  if (current) log('WARNING: Incomplete pair at end of PDF (missing page 2)', 'warn');
  return pairs;
}

export function identifyPagePairs(pages, log = () => {}) {
  let pairs = pairsByOrderNumber(pages, log);
  if (!pairs.length) {
    log('No order numbers found - pairing by CANNED MEATS / BABY PRODUCTS');
    pairs = pairsBySectionMarkers(pages, log);
  }
  return pairs;
}

// ---------------------------------------------------------- drop-off location

export function extractDropoffLocation(pages) {
  const m = (pages[0]?.text || '').match(STH_LOCATION_RE);
  if (m) return m[1].trim();
  // No picklist cover page: use the first Bishop's Order page.
  for (const p of pages) {
    if (!getOrderNumber(p.text)) continue;
    const m2 = p.text.match(STH_LOCATION_RE);
    if (m2) return m2[1].trim();
    const value = fieldValueFromWords(p, ['Pickup', 'Location']);
    return value ? value.replace(/\s*,?\s+(OR|WA)\s*$/, '').trim() : null;
  }
  return null;
}

export function startingNumberForDropoff(location) {
  if (!location) return null;
  const want = location.toLowerCase().trim();
  for (const [name, num] of Object.entries(BIN_NUMBER_MAP)) {
    if (want === name.toLowerCase().trim()) return num;
  }
  // Whole-word match, so "Salem" never matches "West Salem".
  const re = new RegExp(`\\b${escapeRe(want)}\\b`);
  for (const [name, num] of Object.entries(BIN_NUMBER_MAP)) {
    if (re.test(name.toLowerCase())) return num;
  }
  return null;
}

// Location prefix for output file names ("H_"), as the old Rename Files step did.
export function filenamePrefixFor(location) {
  if (!location) return '';
  for (const [name, prefix] of Object.entries(FILENAME_PREFIX)) {
    if (location.includes(name)) return prefix + '_';
  }
  return '';
}

export function hasPrefix(stem) {
  const i = stem.indexOf('_');
  if (i < 0) return false;
  const part = stem.slice(0, i);
  return part.length <= 3 && part === part.toUpperCase() && /[A-Z]/.test(part);
}

export function outputFileName(inputName, prefix) {
  const stem = inputName.replace(/\.pdf$/i, '');
  const pre = prefix && !hasPrefix(stem) ? prefix : '';
  return `${pre}${stem}${OUTPUT_SUFFIX}.pdf`;
}

// ------------------------------------------------------------ stamping pages

let overlayCache = null;

export async function loadOverlayBytes(files) {
  if (overlayCache) return overlayCache;
  const fetchBytes = async path => {
    const res = await fetch(path, { cache: 'no-cache' });
    if (!res.ok) throw new Error(`Could not load overlay file ${path} (${res.status})`);
    return new Uint8Array(await res.arrayBuffer());
  };
  overlayCache = { PAGE_1: await fetchBytes(files.PAGE_1), PAGE_2: await fetchBytes(files.PAGE_2) };
  return overlayCache;
}

async function stampPdf(pdfBytes, pairs, overlayBytes) {
  const doc = await PDFDocument.load(pdfBytes, { ignoreEncryption: true });
  const [front] = await doc.embedPdf(overlayBytes.PAGE_1, [0]);
  const [back] = await doc.embedPdf(overlayBytes.PAGE_2, [0]);
  const fonts = {};
  const fontFor = async name => {
    const key = FONT_MAP[name] ? name : 'Helvetica-Bold';
    if (!fonts[key]) fonts[key] = await doc.embedFont(FONT_MAP[key]);
    return fonts[key];
  };

  const pages = doc.getPages();
  for (const pair of pairs) {
    for (const type of ['PAGE_1', 'PAGE_2']) {
      const page = pages[type === 'PAGE_1' ? pair.page1Index : pair.page2Index];
      const isNew = pair.format === 'NEW';

      // Form overlay
      const form = type === 'PAGE_1' ? front : back;
      const pl = isNew ? NEW_FORMAT_OVERLAY_PLACEMENT[type] : null;
      if (pl) {
        page.drawPage(form, {
          x: pl.dx || 0, y: pl.dy || 0,
          xScale: pl.scale ?? 1, yScale: pl.scale ?? 1,
          rotate: degrees(pl.rotate || 0),
        });
      } else {
        page.drawPage(form, { x: 0, y: 0 });
      }

      // Bin number
      const pos = (isNew ? NEW_FORMAT_BIN_NUMBER_POSITIONS : BIN_NUMBER_POSITIONS)[type];
      page.drawText(String(pair.binNumber), {
        x: pos.x, y: pos.y, size: pos.fontSize || 14,
        font: await fontFor(pos.font), color: rgb(0, 0, 0),
      });
    }
  }
  return doc.save();
}

// ------------------------------------------------------------------ public

/**
 * Process one picklist PDF.
 * @param {Uint8Array} bytes      the PDF file
 * @param {string}     fileName
 * @param {object}     opts       {overlayBytes, startNumber (optional override), log}
 * @returns {{pairs, dropoff, startNumber, outputName, outputBytes}}
 */
export async function processPicklist(bytes, fileName, opts) {
  const log = opts.log || (() => {});
  const pdf = await openPdf(bytes);
  const pages = await readAllPages(pdf, opts.onProgress);
  await pdf.loadingTask.destroy();

  const pairs = identifyPagePairs(pages, log);
  if (!pairs.length) throw new Error("No Bishop's Order pages found");

  const dropoff = extractDropoffLocation(pages);
  let startNumber = opts.startNumber;
  if (startNumber == null) {
    startNumber = startingNumberForDropoff(dropoff);
    if (startNumber == null) {
      log(dropoff
        ? `WARNING: No starting bin number set for "${dropoff}" - using 1`
        : 'WARNING: Could not find the drop-off location - using starting number 1', 'warn');
      startNumber = 1;
    }
  }
  pairs.forEach((p, i) => { p.binNumber = startNumber + i; });

  const outputBytes = await stampPdf(bytes, pairs, opts.overlayBytes);
  const prefix = filenamePrefixFor(pairs[0].pickupLocation || dropoff || '');
  return { pairs, dropoff, startNumber, outputName: outputFileName(fileName, prefix), outputBytes };
}

// Merge several finished PDFs into one, for printing in a single job.
export async function combinePdfs(list) {
  const out = await PDFDocument.create();
  for (const bytes of list) {
    const src = await PDFDocument.load(bytes);
    const copied = await out.copyPages(src, src.getPageIndices());
    copied.forEach(p => out.addPage(p));
  }
  return out.save();
}
