// Text extraction built on pdf.js, shaped like pdfplumber's output so the
// matching rules from the Python version can be ported unchanged.
//
//   getPageWords(page) -> [{text, x0, x1, top, bottom}]   (like extract_words)
//   getPageText(page)  -> "line\nline\n..."                (like extract_text)
//
// Coordinates follow pdfplumber: points, x from the left, `top` measured
// down from the top of the page.

import * as pdfjsLib from '../vendor/pdfjs/pdf.min.mjs';

pdfjsLib.GlobalWorkerOptions.workerSrc =
  new URL('../vendor/pdfjs/pdf.worker.min.mjs', import.meta.url).href;

export { pdfjsLib };

const X_TOLERANCE = 3;   // pdfplumber default
const Y_TOLERANCE = 3;   // pdfplumber default

export async function openPdf(bytes) {
  // pdf.js takes ownership of the buffer it is given, so pass a copy.
  return pdfjsLib.getDocument({ data: bytes.slice(0), isEvalSupported: false }).promise;
}

// Split each pdf.js text run into single characters with estimated positions.
function runsToChars(items, pageHeight) {
  const chars = [];
  for (const it of items) {
    const str = it.str;
    if (!str) continue;
    const [a, b, , , e, f] = it.transform;
    if (Math.abs(b) > Math.abs(a)) continue;           // skip rotated/vertical text
    const size = it.height || Math.hypot(a, b) || 10;
    const cw = str.length ? (it.width || 0) / str.length : 0;
    const top = pageHeight - f - size * 0.8;           // approx. ascent
    const bottom = top + size;
    for (let i = 0; i < str.length; i++) {
      const x0 = e + i * cw;
      chars.push({ text: str[i], x0, x1: x0 + cw, top, bottom });
    }
  }
  return chars;
}

// Group objects whose `top` values are within tolerance of each other.
function clusterByTop(objs, tol) {
  const sorted = [...objs].sort((p, q) => p.top - q.top);
  const groups = [];
  let last = null;
  for (const o of sorted) {
    if (last !== null && o.top - last <= tol) groups[groups.length - 1].push(o);
    else groups.push([o]);
    last = o.top;
  }
  return groups;
}

function charsToWords(chars) {
  const words = [];
  for (const line of clusterByTop(chars, Y_TOLERANCE)) {
    line.sort((p, q) => p.x0 - q.x0);
    let cur = null;
    const flush = () => { if (cur) words.push(cur); cur = null; };
    for (const c of line) {
      if (/\s/.test(c.text)) { flush(); continue; }
      if (cur && c.x0 > cur.x1 + X_TOLERANCE) flush();
      if (!cur) cur = { text: c.text, x0: c.x0, x1: c.x1, top: c.top, bottom: c.bottom };
      else {
        cur.text += c.text;
        cur.x1 = Math.max(cur.x1, c.x1);
        cur.top = Math.min(cur.top, c.top);
        cur.bottom = Math.max(cur.bottom, c.bottom);
      }
    }
    flush();
  }
  return words;
}

function wordsToText(words) {
  return clusterByTop(words, Y_TOLERANCE)
    .map(line => line.sort((p, q) => p.x0 - q.x0).map(w => w.text).join(' '))
    .join('\n');
}

// Read a page once and return {text, words, width, height}.
export async function readPage(pdf, pageNumber) {
  const page = await pdf.getPage(pageNumber);
  const viewport = page.getViewport({ scale: 1 });
  const content = await page.getTextContent();
  const chars = runsToChars(content.items, viewport.height);
  const words = charsToWords(chars);
  const text = wordsToText(words);
  page.cleanup();
  return { text, words, width: viewport.width, height: viewport.height };
}

export async function readAllPages(pdf, onProgress) {
  const pages = [];
  for (let i = 1; i <= pdf.numPages; i++) {
    pages.push(await readPage(pdf, i));
    if (onProgress) onProgress(i, pdf.numPages);
  }
  return pages;
}
