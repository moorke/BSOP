// Minimal .xlsx editor that changes only the cells it is told to change.
//
// An .xlsx file is a zip of XML files. Rather than rebuilding the whole
// workbook (which can lose formatting, print settings, charts or formulas),
// this opens the zip, edits the <c> cell elements of one worksheet, and puts
// everything else back untouched. Excel is told to recalculate on open so
// formulas that depend on the edited cells show the new totals.

import { unzipSync, zipSync, strFromU8, strToU8 } from '../vendor/fflate.js';

const NS_MAIN = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const NS_REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const NS_PKG_REL = 'http://schemas.openxmlformats.org/package/2006/relationships';
const XML_DECL = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\r\n';

export function colLetter(n) {
  let s = '';
  while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); }
  return s;
}

function colNumber(letters) {
  let n = 0;
  for (const ch of letters) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n;
}

function splitRef(ref) {
  const m = /^([A-Z]+)(\d+)$/.exec(ref);
  return { col: colNumber(m[1]), row: Number(m[2]) };
}

const parse = text => {
  const doc = new DOMParser().parseFromString(text, 'application/xml');
  const err = doc.getElementsByTagName('parsererror')[0];
  if (err) throw new Error('Could not read the workbook (XML error)');
  return doc;
};
const serialize = doc => XML_DECL + new XMLSerializer().serializeToString(doc.documentElement);
const children = (el, name) => [...el.childNodes].filter(n => n.nodeType === 1 && n.localName === name);
const child = (el, name) => children(el, name)[0] || null;
const resolvePath = (target) => target.startsWith('/') ? target.slice(1) : 'xl/' + target.replace(/^\.\//, '');

class Sheet {
  constructor(book, name, path, doc) {
    this.book = book;
    this.name = name;
    this.path = path;
    this.doc = doc;
    this.data = doc.getElementsByTagNameNS(NS_MAIN, 'sheetData')[0];
    this.rows = new Map();
    for (const r of children(this.data, 'row')) this.rows.set(Number(r.getAttribute('r')), r);
    this.dirty = false;
  }

  maxRow() {
    let max = 0;
    for (const [n, r] of this.rows) if (children(r, 'c').length && n > max) max = n;
    return max;
  }

  _cell(row, col, create) {
    let rowEl = this.rows.get(row);
    if (!rowEl) {
      if (!create) return null;
      rowEl = this.doc.createElementNS(NS_MAIN, 'row');
      rowEl.setAttribute('r', String(row));
      const after = [...this.rows.keys()].filter(n => n > row).sort((a, b) => a - b)[0];
      this.data.insertBefore(rowEl, after ? this.rows.get(after) : null);
      this.rows.set(row, rowEl);
    }
    let next = null;
    for (const c of children(rowEl, 'c')) {
      const pos = splitRef(c.getAttribute('r'));
      if (pos.col === col) return c;
      if (pos.col > col) { next = c; break; }
    }
    if (!create) return null;
    const c = this.doc.createElementNS(NS_MAIN, 'c');
    c.setAttribute('r', colLetter(col) + row);
    // Inherit the row's default style, if it has one.
    if (rowEl.getAttribute('customFormat') === '1' && rowEl.getAttribute('s')) c.setAttribute('s', rowEl.getAttribute('s'));
    rowEl.insertBefore(c, next);
    return c;
  }

  // {column number: value} for the cells that exist in a row.
  rowValues(row) {
    const out = new Map();
    const rowEl = this.rows.get(row);
    if (!rowEl) return out;
    for (const c of children(rowEl, 'c')) {
      const col = splitRef(c.getAttribute('r')).col;
      out.set(col, this.getValue(row, col));
    }
    return out;
  }

  hasFormula(row, col) {
    const c = this._cell(row, col, false);
    return !!(c && child(c, 'f'));
  }

  // Returns a number, a string, or null.
  getValue(row, col) {
    const c = this._cell(row, col, false);
    if (!c) return null;
    const t = c.getAttribute('t');
    if (t === 'inlineStr') {
      const is = child(c, 'is');
      return is ? [...is.getElementsByTagNameNS(NS_MAIN, 't')].map(x => x.textContent).join('') : '';
    }
    const v = child(c, 'v');
    if (!v) return null;
    if (t === 's') return this.book.sharedStrings[Number(v.textContent)] ?? '';
    if (t === 'str' || t === 'e') return v.textContent;
    if (t === 'b') return v.textContent === '1';
    const num = Number(v.textContent);
    return Number.isNaN(num) ? v.textContent : num;
  }

  _strip(c) {
    for (const name of ['f', 'v', 'is']) for (const el of children(c, name)) c.removeChild(el);
    c.removeAttribute('t');
  }

  clear(row, col) {
    const c = this._cell(row, col, false);
    if (!c || (!child(c, 'v') && !child(c, 'is') && !child(c, 'f'))) return;
    this._strip(c);
    this.dirty = true;
  }

  setNumber(row, col, value) {
    const c = this._cell(row, col, true);
    this._strip(c);
    const v = this.doc.createElementNS(NS_MAIN, 'v');
    v.textContent = String(value);
    c.appendChild(v);
    this.dirty = true;
  }

  setString(row, col, value) {
    if (value == null || value === '') { this.clear(row, col); return; }
    const c = this._cell(row, col, true);
    this._strip(c);
    c.setAttribute('t', 'inlineStr');
    const is = this.doc.createElementNS(NS_MAIN, 'is');
    const t = this.doc.createElementNS(NS_MAIN, 't');
    if (/^\s|\s$/.test(value)) t.setAttributeNS('http://www.w3.org/XML/1998/namespace', 'xml:space', 'preserve');
    t.textContent = value;
    is.appendChild(t);
    c.appendChild(is);
    this.dirty = true;
  }
}

export class Workbook {
  static open(bytes) {
    const wb = new Workbook();
    wb.files = unzipSync(bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes));
    if (!wb.files['xl/workbook.xml']) throw new Error('This does not look like an Excel (.xlsx) workbook');
    wb.workbookDoc = parse(strFromU8(wb.files['xl/workbook.xml']));

    const rels = parse(strFromU8(wb.files['xl/_rels/workbook.xml.rels']));
    const targets = {};
    for (const r of rels.getElementsByTagNameNS(NS_PKG_REL, 'Relationship')) {
      targets[r.getAttribute('Id')] = resolvePath(r.getAttribute('Target'));
    }
    wb.sheetPaths = {};
    for (const s of wb.workbookDoc.getElementsByTagNameNS(NS_MAIN, 'sheet')) {
      wb.sheetPaths[s.getAttribute('name')] = targets[s.getAttributeNS(NS_REL, 'id')];
    }

    wb.sharedStrings = [];
    const sst = wb.files['xl/sharedStrings.xml'];
    if (sst) {
      const doc = parse(strFromU8(sst));
      for (const si of doc.getElementsByTagNameNS(NS_MAIN, 'si')) {
        // Plain text, or rich text runs; skip phonetic (rPh) text.
        const parts = [...si.getElementsByTagNameNS(NS_MAIN, 't')]
          .filter(t => t.parentNode.localName !== 'rPh').map(t => t.textContent);
        wb.sharedStrings.push(parts.join(''));
      }
    }
    wb.sheets = {};
    return wb;
  }

  sheetNames() { return Object.keys(this.sheetPaths); }

  sheet(name) {
    if (this.sheets[name]) return this.sheets[name];
    const path = this.sheetPaths[name];
    if (!path || !this.files[path]) throw new Error(`The workbook has no sheet named "${name}"`);
    const s = new Sheet(this, name, path, parse(strFromU8(this.files[path])));
    this.sheets[name] = s;
    return s;
  }

  save() {
    let changed = false;
    for (const s of Object.values(this.sheets)) {
      if (!s.dirty) continue;
      this.files[s.path] = strToU8(serialize(s.doc));
      changed = true;
    }
    if (changed) {
      // Ask Excel to recalculate every formula when the file is next opened.
      let calcPr = this.workbookDoc.getElementsByTagNameNS(NS_MAIN, 'calcPr')[0];
      if (!calcPr) {
        calcPr = this.workbookDoc.createElementNS(NS_MAIN, 'calcPr');
        const root = this.workbookDoc.documentElement;
        const before = child(root, 'oleSize') || child(root, 'customWorkbookViews') || child(root, 'pivotCaches')
          || child(root, 'smartTagPr') || child(root, 'smartTagTypes') || child(root, 'webPublishing')
          || child(root, 'fileRecoveryPr') || child(root, 'webPublishObjects') || child(root, 'extLst');
        root.insertBefore(calcPr, before);
      }
      calcPr.setAttribute('fullCalcOnLoad', '1');
      this.files['xl/workbook.xml'] = strToU8(serialize(this.workbookDoc));
    }
    // Keep Excel's own order of entries; store already-compressed media as-is.
    const out = {};
    for (const [name, data] of Object.entries(this.files)) {
      out[name] = /\.(png|jpe?g|gif|emf|wmf|bin)$/i.test(name) ? [data, { level: 0 }] : data;
    }
    return zipSync(out, { level: 6 });
  }
}
