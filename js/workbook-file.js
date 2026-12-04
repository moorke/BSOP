// Choosing and saving an Excel workbook from the browser.
//
// Edge and Chrome: the File System Access API lets the page open and save
// workbooks in the "Excel Files" folder, which is connected once per computer
// and remembered (the browser may ask once per visit for permission to edit).
// Other browsers can't do this: the user picks the workbook each time and an
// updated copy is downloaded instead.

export const canSaveInPlace = typeof window !== 'undefined' && 'showDirectoryPicker' in window;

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
// A folder on the computer (the "Excel Files" folder, or Downloads).
// Connected once per computer (Edge/Chrome) and remembered; after that files
// are found by name and saved in place.

export class LinkedFolder {
  /**
   * @param {string} key      name it is remembered under
   * @param {object} [picker] options for showDirectoryPicker, e.g. {startIn: 'downloads'}
   */
  constructor(key, picker = {}) {
    this.key = key;
    this.pickerOptions = picker;
    this.dir = null;
  }

  get connected() { return !!this.dir; }
  get name() { return this.dir?.name || null; }

  async restore() {
    if (!canSaveInPlace) return false;
    try {
      const h = await idbGet(this.key);
      if (h) { this.dir = h; return true; }
    } catch { /* storage unavailable */ }
    return false;
  }

  async pick() {
    this.dir = await window.showDirectoryPicker({ id: 'bsop-' + this.key, mode: 'readwrite', ...this.pickerOptions });
    try { await idbSet(this.key, this.dir); } catch { /* not fatal */ }
  }

  // Must be called from a click (the browser may show a permission prompt).
  async ensurePermission() {
    if (!this.dir) return false;
    const opts = { mode: 'readwrite' };
    if ((await this.dir.queryPermission(opts)) === 'granted') return true;
    return (await this.dir.requestPermission(opts)) === 'granted';
  }

  async _handle(fileName) {
    try {
      return await this.dir.getFileHandle(fileName);
    } catch (e) {
      if (e.name === 'NotFoundError') throw new Error(`${fileName} was not found in the "${this.name}" folder`);
      throw e;
    }
  }

  // Names of the files directly in the folder.
  async fileNames() {
    const names = [];
    for await (const [name, h] of this.dir.entries()) if (h.kind === 'file') names.push(name);
    return names.sort((a, b) => a.localeCompare(b));
  }

  async exists(fileName) {
    try { await this.dir.getFileHandle(fileName); return true; } catch { return false; }
  }

  // Rename a file in the folder. Uses move() where the browser has it,
  // otherwise copies to the new name and removes the old file.
  async rename(oldName, newName) {
    if (await this.exists(newName)) throw new Error(`${newName} already exists`);
    const h = await this._handle(oldName);
    if (typeof h.move === 'function') {
      try { await h.move(newName); return; } catch (e) {
        // Fall back to copy-and-delete where the browser won't move the file.
        if (!['NotSupportedError', 'TypeError', 'NotAllowedError', 'SecurityError'].includes(e.name)) throw e;
      }
    }
    const data = await (await h.getFile()).arrayBuffer();
    const nh = await this.dir.getFileHandle(newName, { create: true });
    const w = await nh.createWritable();
    await w.write(data);
    await w.close();
    await this.dir.removeEntry(oldName);
  }

  async read(fileName) {
    const f = await (await this._handle(fileName)).getFile();
    return new Uint8Array(await f.arrayBuffer());
  }

  // Save a file; with {create: true} a new file is made if it isn't there yet.
  async write(fileName, bytes, { create = false } = {}) {
    const h = create ? await this.dir.getFileHandle(fileName, { create: true }) : await this._handle(fileName);
    let w;
    try {
      w = await h.createWritable();
      await w.write(bytes);
      await w.close();
    } catch (e) {
      try { await w?.abort(); } catch { /* ignore */ }
      if (e.name === 'NoModificationAllowedError' || e.name === 'InvalidStateError' || /lock|in use|being used/i.test(e.message)) {
        throw new Error(`Could not save ${fileName} – is it open in Excel? Close it and try again.`);
      }
      throw new Error(`Could not save ${fileName}: ${e.message}`);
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
