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
  return log;
}

const isPdf = f => /\.pdf$/i.test(f.name) || f.type === 'application/pdf';

/**
 * Wire up a drop zone + hidden file input + file list.
 * @param {{drop: HTMLElement, input: HTMLInputElement, list: HTMLElement, log?: Function, onChange: Function}} o
 */
export function setupPdfPicker({ drop, input, list, log, onChange }) {
  let files = [];
  const set = fl => {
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
      log(`Selected ${files.length} file(s):`);
      files.forEach(f => log(`  - ${f.name}`));
    }
    onChange(files);
  };
  input.addEventListener('change', () => set(input.files));
  ['dragenter', 'dragover'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add('over'); }));
  ['dragleave', 'drop'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.remove('over'); }));
  drop.addEventListener('drop', e => set(e.dataTransfer.files));
  return { get files() { return files; } };
}

// Keep the browser from opening a PDF dropped anywhere else on the page.
window.addEventListener('dragover', e => e.preventDefault());
window.addEventListener('drop', e => e.preventDefault());
