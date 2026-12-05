// Shared page helpers: status log and PDF drop zones.

export function makeLogger(pre) {
  const log = (msg, cls) => {
    const line = document.createElement('div');
    if (cls) line.className = cls;
    line.textContent = msg || '\u00a0';   // keep blank lines visible
    pre.appendChild(line);
    pre.scrollTop = pre.scrollHeight;
  };
  log.rule = () => log('='.repeat(60), 'head');
  // A line with a link, e.g. a finished file to open or download.
  log.link = (before, label, href, { download = null, cls = 'ok' } = {}) => {
    const line = document.createElement('div');
    line.className = cls;
    line.append(before);
    const a = document.createElement('a');
    a.href = href;
    a.textContent = label;
    if (download) a.download = download;
    else { a.target = '_blank'; a.rel = 'noopener'; }
    line.append(a);
    pre.appendChild(line);
    pre.scrollTop = pre.scrollHeight;
  };
  return log;
}

const isPdf = f => /\.pdf$/i.test(f.name) || f.type === 'application/pdf';

/**
 * Wire up a drop zone + hidden file input + file list.
 * @param {{drop: HTMLElement, input: HTMLInputElement, list: HTMLElement, log?: Function, onChange: Function}} o
 */
export function setupPdfPicker({ drop, input, list, log, onChange }) {
  let files = [];
  let prefilled = false;
  const set = (fl, note) => {
    files = [...fl].filter(isPdf);
    list.innerHTML = '';
    for (const f of files) {
      const li = document.createElement('li');
      const name = document.createElement('span');
      const size = document.createElement('span');
      name.textContent = f.name;
      size.className = 'size';
      size.textContent = `${Math.round(f.size / 1024)} KB`;
      li.append(name, size);
      list.appendChild(li);
    }
    if (log && files.length) {
      log(note || `Selected ${files.length} file(s):`);
      files.forEach(f => log(`  - ${f.name}`));
    }
    onChange(files);
  };
  const choose = fl => { prefilled = false; set(fl); };
  input.addEventListener('change', () => choose(input.files));
  ['dragenter', 'dragover'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add('over'); }));
  ['dragleave', 'drop'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.remove('over'); }));
  drop.addEventListener('drop', e => choose(e.dataTransfer.files));
  return {
    get files() { return files; },
    // Fill in files chosen elsewhere (e.g. this week's picklists), unless the
    // user has already chosen files here themselves.
    prefill(fl, note) {
      if (files.length && !prefilled) return false;
      prefilled = true;
      set(fl, note);
      return true;
    },
  };
}

// Keep the browser from opening a PDF dropped anywhere else on the page.
window.addEventListener('dragover', e => e.preventDefault());
window.addEventListener('drop', e => e.preventDefault());
