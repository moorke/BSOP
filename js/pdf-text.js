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
  // fontExtraProperties keeps real font names (e.g. "Arial-BoldMT"), used to spot bold headings.
  return pdfjsLib.getDocument({ data: bytes.slice(0), isEvalSupported: false, fontExtraProperties: true }).promise;
}

// Split each pdf.js text run into single characters with estimated positions.
function runsToChars(items, pageHeight, fontNames = null) {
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
    const fontname = fontNames ? (fontNames.get(it.fontName) || '') : undefined;
    for (let i = 0; i < str.length; i++) {
      const x0 = e + i * cw;
      chars.push({ text: str[i], x0, x1: x0 + cw, top, bottom, fontname, size });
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

// splitOnFont: like pdfplumber's extract_words(extra_attrs=["fontname", "size"]),
// a change of font or size also starts a new word.
function charsToWords(chars, splitOnFont = false) {
  const words = [];
  for (const line of clusterByTop(chars, Y_TOLERANCE)) {
    line.sort((p, q) => p.x0 - q.x0);
    let cur = null;
    const flush = () => { if (cur) words.push(cur); cur = null; };
    for (const c of line) {
      if (/\s/.test(c.text)) { flush(); continue; }
      if (cur && c.x0 > cur.x1 + X_TOLERANCE) flush();
      if (cur && splitOnFont && (c.fontname !== cur.fontname || Math.abs(c.size - cur.size) > 0.01)) flush();
      if (!cur) cur = { text: c.text, x0: c.x0, x1: c.x1, top: c.top, bottom: c.bottom, fontname: c.fontname, size: c.size };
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
// With {fonts: true} also returns fontWords: words carrying their font name
// and size, split where the font changes (needed to spot bold headings).
export async function readPage(pdf, pageNumber, { fonts = false } = {}) {
  const page = await pdf.getPage(pageNumber);
  const viewport = page.getViewport({ scale: 1 });
  const content = await page.getTextContent();
  const chars = runsToChars(content.items, viewport.height);
  const words = charsToWords(chars);
  const text = wordsToText(words);
  const result = { text, words, width: viewport.width, height: viewport.height };
  if (fonts) {
    await page.getOperatorList();          // makes pdf.js load the fonts
    const names = new Map();
    for (const it of content.items) {
      if (names.has(it.fontName)) continue;
      let name = '';
      try { name = page.commonObjs.get(it.fontName)?.name || ''; } catch { /* not loaded */ }
      names.set(it.fontName, name);
    }
    result.fontWords = charsToWords(runsToChars(content.items, viewport.height, names), true);
  }
  page.cleanup();
  return result;
}

export async function readAllPages(pdf, onProgress, opts) {
  const pages = [];
  for (let i = 1; i <= pdf.numPages; i++) {
    pages.push(await readPage(pdf, i, opts));
    if (onProgress) onProgress(i, pdf.numPages);
  }
  return pages;
}
