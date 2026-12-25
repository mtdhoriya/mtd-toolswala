const $ = (selector) => document.querySelector(selector);
const tools = {
  compress: ['Compress & Resize Image', 'Choose a target in KiB (1 KiB = 1,024 bytes). The tool can reduce resolution to reach it. Transparent images keep transparency in WebP.', 'image'],
  convert: ['Convert Image', 'Convert a JPG, PNG or WebP image. JPG fills transparent areas with white. Animated inputs are not supported as animation.', 'image'],
  'image-pdf': ['Images to PDF', 'Add JPG, PNG or WebP images. Reorder them below; each becomes one portrait or landscape A4 page. Transparent areas are filled white.', 'image', true],
  merge: ['Merge PDFs', 'Choose at least two PDFs and set the order below. Form behavior and digital signatures are not preserved.', 'pdf', true],
  split: ['Extract PDF Pages', 'Choose a PDF and enter page numbers and ranges, such as 1,3-5. Order is preserved; repeated pages are included only once.', 'pdf'],
};
const imageTypes = ['image/jpeg', 'image/png', 'image/webp'];
const extension = {'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp'};
const cards = [...document.querySelectorAll('.card')];
const workspace = $('#workspace'), fileInput = $('#files'), status = $('#status'), run = $('#run'), download = $('#download'), settings = $('#settings');
let selected = [], active, resultURL, revision = 0, library;
const MB = 1024 * 1024;
const sizeLabel = n => n < 1024 ? n + ' B' : n < MB ? (n / 1024).toFixed(1) + ' KiB' : (n / MB).toFixed(2) + ' MiB';

function clearResult() {
  if (resultURL) URL.revokeObjectURL(resultURL);
  resultURL = undefined;
  download.hidden = true;
  download.removeAttribute('href');
}

function route(focus) {
  const next = location.hash.slice(1);
  revision++;
  selected = [];
  active = Object.hasOwn(tools, next) ? next : undefined;
  workspace.hidden = !active;
  clearResult();
  status.textContent = '';
  run.disabled = false;
  $('#tool-form').reset();
  $('#selected').replaceChildren();
  if (!active) return;
  const [title, help, kind, multiple] = tools[active];
  $('#tool-title').textContent = title;
  $('#tool-help').textContent = help;
  $('#file-label').textContent = multiple ? 'Choose files' : 'Choose a file';
  fileInput.accept = kind === 'image' ? 'image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp' : 'application/pdf,.pdf';
  fileInput.multiple = Boolean(multiple);
  run.textContent = {compress:'Compress image',convert:'Convert image','image-pdf':'Create PDF',merge:'Merge PDFs',split:'Extract pages'}[active];
  settings.innerHTML = {
    compress: '<label for="target">Target size (KiB)</label><input id="target" type="number" min="5" max="20480" step="1" value="100" required>',
    convert: '<label for="format">Output format</label><select id="format"><option value="image/jpeg">JPG</option><option value="image/png">PNG</option><option value="image/webp">WebP</option></select>',
    split: '<label for="pages">Page numbers or ranges</label><input id="pages" type="text" required maxlength="400" placeholder="1,3-5">',
  }[active] || '';
  if (focus) { $('#tool-title').focus({preventScroll:true}); workspace.scrollIntoView(); }
}

function filterCards() {
  const q = $('#search').value.trim().toLowerCase();
  const filter = $('.filters button[aria-pressed=true]').dataset.filter;
  let visible = 0;
  for (const card of cards) {
    const hay = (card.textContent + ' ' + card.dataset.description).toLowerCase();
    card.hidden = !(q.split(/\s+/).every(word => hay.includes(word)) && (filter === 'all' || card.dataset.categories.split(' ').includes(filter)));
    if (!card.hidden) visible++;
  }
  $('#empty').hidden = visible > 0;
}
$('#search').addEventListener('input', filterCards);
document.querySelectorAll('.filters button').forEach(btn => btn.addEventListener('click', () => {
  document.querySelectorAll('.filters button').forEach(item => item.setAttribute('aria-pressed', String(item === btn)));
  filterCards();
}));

function orderList() {
  const list = $('#selected');
  list.replaceChildren();
  selected.forEach((file, index) => {
    const item = document.createElement('li');
    item.append(document.createTextNode(file.name));
    if (selected.length > 1) for (const [step, label] of [[-1,'Up'],[1,'Down']]) {
      if (!selected[index + step]) continue;
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = label;
      button.setAttribute('aria-label', label + ': ' + file.name);
      button.addEventListener('click', () => {
        revision++;
        run.disabled = false;
        [selected[index], selected[index + step]] = [selected[index + step], selected[index]];
        clearResult();
        status.textContent = '';
        orderList();
        const newItem = list.children[index + step];
        const nextButton = [...newItem.querySelectorAll('button')].find(b => b.textContent === label) || newItem.querySelector('button');
        nextButton?.focus();
      });
      item.append(button);
    }
    list.append(item);
  });
}
fileInput.addEventListener('change', () => {
  revision++;
  run.disabled = false;
  clearResult();
  status.textContent = '';
  selected = [...fileInput.files];
  orderList();
});
settings.addEventListener('input', () => { revision++; run.disabled = false; clearResult(); status.textContent = ''; });

function canvasFor(bitmap, maxEdge = 4096) {
  const scale = Math.min(1, maxEdge / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  return canvas;
}
function encode(canvas, type, quality) {
  return new Promise((resolve, reject) => canvas.toBlob(blob => {
    if (!blob || blob.type !== type) reject(new Error('This browser cannot save the selected output format.'));
    else resolve(blob);
  }, type, quality));
}
async function bitmapFor(file) {
  if (file.size > 25 * MB) throw new Error('Choose an image smaller than 25 MiB.');
  if (file.type && !imageTypes.includes(file.type)) throw new Error('Choose a JPG, PNG or WebP image.');
  try { return await createImageBitmap(file); }
  catch { throw new Error('Could not open this image. Try a valid JPG, PNG or WebP file.'); }
}
async function imageOutput(file, type, target, maxEdge = 4096) {
  const bitmap = await bitmapFor(file);
  try {
    let edge = maxEdge, best;
    for (;;) {
      const canvas = canvasFor(bitmap, edge);
      const ctx = canvas.getContext('2d');
      if (type === 'image/jpeg') { ctx.fillStyle = 'white'; ctx.fillRect(0, 0, canvas.width, canvas.height); }
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      for (const quality of target ? [.92,.78,.64,.50,.36,.22] : [.92]) {
        const blob = await encode(canvas, type, quality);
        const candidate = {blob, width:canvas.width, height:canvas.height};
        if (!best || blob.size < best.blob.size) best = candidate;
        if (!target || blob.size <= target) { canvas.width = canvas.height = 0; return candidate; }
      }
      canvas.width = canvas.height = 0;
      if (edge <= 96) return best;
      edge = Math.max(96, Math.min(Math.round(Math.max(bitmap.width, bitmap.height) * .76), Math.round(edge * .76)));
    }
  } finally { bitmap.close(); }
}

function pdfLibrary() {
  if (window.PDFLib) return Promise.resolve(window.PDFLib);
  if (!library) library = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = './assets/vendor/pdf-lib.min.js';
    script.integrity = 'sha384-weMABwrltA6jWR8DDe9Jp5blk+tZQh7ugpCsF3JwSA53WZM9/14PjS5LAJNHNjAI';
    const fail = () => { clearTimeout(timer); script.remove(); library = undefined; reject(new Error('Could not load the PDF library. Reload this page and try again.')); };
    const timer = setTimeout(fail, 15000);
    script.onerror = fail;
    script.onload = () => { if (!window.PDFLib) { fail(); return; } clearTimeout(timer); resolve(window.PDFLib); };
    document.head.append(script);
  });
  return library;
}
function pageIndices(spec, count) {
  const result = new Set();
  for (const range of spec.split(',')) {
    const match = range.trim().match(/^(\d+)(?:\s*-\s*(\d+))?$/);
    const first = Number(match?.[1]), last = Number(match?.[2] ?? match?.[1]);
    if (!Number.isSafeInteger(first) || !Number.isSafeInteger(last) || first < 1 || last < first || last > count) {
      throw new Error('Enter valid page numbers from 1 to ' + count + ', for example 1 or 1-2 if available.');
    }
    for (let n = first; n <= last; n++) result.add(n - 1);
  }
  return [...result];
}
async function inputPdf(PDFDocument, file) {
  if (!/\.pdf$/i.test(file.name) && file.type !== 'application/pdf') throw new Error('Choose PDF files.');
  try { return await PDFDocument.load(await file.arrayBuffer(), {updateMetadata:false}); }
  catch { throw new Error('Could not open ' + file.name + '. Check that it is a valid PDF and not password-protected.'); }
}
async function makePdf(mode, files, pageSpec) {
  const {PDFDocument, PageSizes} = await pdfLibrary();
  const pdf = await PDFDocument.create();
  if (mode === 'image-pdf') {
    for (const file of files) {
      const {blob} = await imageOutput(file, 'image/jpeg', 0, 2200);
      const image = await pdf.embedJpg(await blob.arrayBuffer());
      const a4 = PageSizes.A4;
      const [w,h] = image.width > image.height ? [a4[1],a4[0]] : a4;
      const page = pdf.addPage([w,h]);
      const fit = image.scaleToFit(w-40,h-40);
      page.drawImage(image, {x:(w-fit.width)/2,y:(h-fit.height)/2,...fit});
    }
  } else {
    for (const file of files) {
      const input = await inputPdf(PDFDocument, file);
      if (input.getPageCount() === 0) throw new Error('One PDF has no pages.');
      for (const page of await pdf.copyPages(input, mode === 'split' ? pageIndices(pageSpec, input.getPageCount()) : input.getPageIndices())) pdf.addPage(page);
    }
  }
  return {blob:new Blob([await pdf.save()], {type:'application/pdf'}), pages:pdf.getPageCount()};
}

$('#tool-form').addEventListener('submit', async event => {
  event.preventDefault();
  if (!active) return;
  const request = ++revision;
  const mode = active, files = selected.slice(), base = files[0]?.name.replace(/\.[^.]+$/, '') || 'file';
  const target = mode === 'compress' ? $('#target').valueAsNumber * 1024 : 0;
  const format = mode === 'compress' ? 'image/webp' : $('#format')?.value;
  const pageSpec = $('#pages')?.value;
  clearResult();
  status.textContent = 'Processing…';
  run.disabled = true;
  try {
    if (files.length < (mode === 'merge' ? 2 : 1)) throw new Error('Choose ' + (mode === 'merge' ? 'at least two PDF files.' : 'a file first.'));
    if (files.length > 20 || files.reduce((n, f) => n + f.size, 0) > 60 * MB) throw new Error('Choose up to 20 files and 60 MiB in total.');
    let result, name, info;
    if (mode === 'compress' || mode === 'convert') {
      result = await imageOutput(files[0], format, target);
      name = base + (mode === 'compress' ? '-compressed.' : '-converted.') + extension[format];
      const originalAlreadyFits = mode === 'compress' && files[0].size <= target && result.blob.size >= files[0].size;
      if (originalAlreadyFits) {
        result = {...result, blob:files[0]};
        name = files[0].name;
        info = 'Your original already meets the target: ' + sizeLabel(result.blob.size) + '. No smaller result was needed.';
      } else {
        info = (target && result.blob.size > target ? 'Target not reached. ' : '') +
          sizeLabel(files[0].size) + ' → ' + sizeLabel(result.blob.size) + ' (' + result.width + ' × ' + result.height + ' px).';
      }
    } else {
      result = await makePdf(mode, files, pageSpec);
      name = {merge:'merged.pdf', split:base+'-selected-pages.pdf', 'image-pdf':'images.pdf'}[mode];
      info = result.pages + ' page(s) · ' + sizeLabel(result.blob.size);
    }
    if (request !== revision) return;
    resultURL = URL.createObjectURL(result.blob);
    download.href = resultURL;
    download.download = name;
    download.textContent = 'Download ' + (result.blob.type === 'application/pdf' ? 'PDF' : 'image');
    download.hidden = false;
    status.textContent = info;
  } catch (error) {
    if (request === revision) status.textContent = error.message || 'Processing failed. Try a smaller or different file.';
  } finally { if (request === revision) run.disabled = false; }
});
window.addEventListener('hashchange', () => route(true));
route(Boolean(location.hash && location.hash !== '#tools'));
