// Choosing and saving an Excel workbook from the browser.
//
// Edge and Chrome: the File System Access API lets the page save straight
// back to the file the user picked, and remember it for next time (the
// browser asks once per visit for permission to edit it).
// Other browsers: the user picks the file each time and an updated copy is
// downloaded instead.

export const canSaveInPlace = typeof window !== 'undefined' && 'showOpenFilePicker' in window;

const XLSX_TYPES = [{
  description: 'Excel workbook',
  accept: { 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': ['.xlsx'] },
}];

// --- tiny IndexedDB store for remembered file handles -----------------------

function idb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('bsop', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('handles');
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
async function idbGet(key) {
  const db = await idb();
  return new Promise((resolve, reject) => {
    const req = db.transaction('handles').objectStore('handles').get(key);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
async function idbSet(key, value) {
  const db = await idb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('handles', 'readwrite');
    tx.objectStore('handles').put(value, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

// ---------------------------------------------------------------------------

export class WorkbookFile {
  /** @param {string} key  name used to remember this workbook, e.g. 'totals' */
  constructor(key) {
    this.key = key;
    this.handle = null;   // FileSystemFileHandle (Edge/Chrome)
    this.file = null;     // File (other browsers)
  }

  get name() { return this.handle?.name || this.file?.name || null; }
  get chosen() { return !!(this.handle || this.file); }
  get savesInPlace() { return !!this.handle; }

  // Load a remembered file (Edge/Chrome). Returns true if one was found.
  async restore() {
    if (!canSaveInPlace) return false;
    try {
      const h = await idbGet(this.key);
      if (h) { this.handle = h; return true; }
    } catch { /* storage unavailable - just ask again */ }
    return false;
  }

  // Show the browser's file picker (Edge/Chrome).
  async pick() {
    const [h] = await window.showOpenFilePicker({ types: XLSX_TYPES, multiple: false });
    this.handle = h;
    this.file = null;
    try { await idbSet(this.key, h); } catch { /* not fatal */ }
  }

  // For browsers without the picker: a File from an <input type=file>.
  useFile(file) {
    this.file = file;
    this.handle = null;
  }

  // Must be called from a click (the browser shows a permission prompt).
  async ensurePermission() {
    if (!this.handle) return true;
    const opts = { mode: 'readwrite' };
    if ((await this.handle.queryPermission(opts)) === 'granted') return true;
    return (await this.handle.requestPermission(opts)) === 'granted';
  }

  async read() {
    const f = this.handle ? await this.handle.getFile() : this.file;
    if (!f) throw new Error('No workbook chosen');
    return new Uint8Array(await f.arrayBuffer());
  }

  // Save in place. Throws a friendly error if Excel has the file open.
  async write(bytes) {
    if (!this.handle) throw new Error('This browser cannot save in place');
    let w;
    try {
      w = await this.handle.createWritable();
      await w.write(bytes);
      await w.close();
    } catch (e) {
      try { await w?.abort(); } catch { /* ignore */ }
      if (e.name === 'NoModificationAllowedError' || e.name === 'InvalidStateError' || /lock|in use|being used/i.test(e.message)) {
        throw new Error(`Could not save ${this.name} – is it open in Excel? Close it and try again.`);
      }
      throw new Error(`Could not save ${this.name}: ${e.message}`);
    }
  }
}

// Trigger a browser download of some bytes.
export function downloadBytes(bytes, name, type = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet') {
  const url = URL.createObjectURL(new Blob([bytes], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
