// Files attached to a prompt (documents, PDFs, images, audio, video, anything else).
// They are copied into the run's worktree under .teamide/attachments/ (git-excluded, so never
// committed, and readable inside the sandbox), and turned into something every agent can use:
// text pulled out of Word / PowerPoint / Excel / OpenDocument files, PDF text, video keyframes,
// audio and video details. The prompt gets a section that lists each file and its readable forms.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const zlib = require('node:zlib');
const { execFile } = require('node:child_process');

const DIR = path.join('.teamide', 'attachments');
const MAX_FILE = 500 * 1024 * 1024;   // a file picked from disk
const MAX_DATA = 50 * 1024 * 1024;    // a pasted file (sent through IPC as bytes)
const MAX_TOTAL = 1024 * 1024 * 1024;
const MAX_COUNT = 20;
const MAX_TEXT = 2 * 1024 * 1024;     // extracted text kept per file

const EXT = {
  image: /\.(png|jpe?g|gif|webp|bmp|svg|avif|heic|tiff?)$/i,
  pdf: /\.pdf$/i,
  ooxml: /\.(docx|docm|dotx|pptx|pptm|xlsx|xlsm)$/i,
  odf: /\.(odt|ods|odp|ott)$/i,
  legacy: /\.(doc|rtf|wpd|ppt|pps|xls|pages|key|numbers)$/i,
  audio: /\.(mp3|wav|flac|ogg|oga|opus|m4a|aac|wma|aiff?|amr)$/i,
  video: /\.(mp4|m4v|mov|mkv|webm|avi|wmv|flv|mpe?g|3gp|ogv)$/i,
};
const kindOf = (name) => Object.keys(EXT).find((k) => EXT[k].test(name)) || 'file';

const run = (cmd, args, timeout = 60000) => new Promise((resolve) => {
  execFile(cmd, args, { timeout, maxBuffer: 16 * 1024 * 1024 }, (err, stdout) => resolve(err ? null : String(stdout)));
});
const fmtSize = (n) => n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1048576).toFixed(1)} MB`;
const safeName = (n) => (path.basename(String(n || 'file')).replace(/[^\w.\- ()[\]]+/g, '_').replace(/^\.+/, '').slice(-120)) || 'file';

// Check what the UI sent before any work starts, so mistakes fail fast with a clear message.
function validate(items) {
  if (items == null) return [];
  if (!Array.isArray(items)) throw new Error('Attachments must be a list');
  if (items.length > MAX_COUNT) throw new Error(`Attach at most ${MAX_COUNT} files at a time`);
  let total = 0;
  const out = items.map((it) => {
    if (it?.data != null) {
      const data = Buffer.from(it.data);
      if (data.length > MAX_DATA) throw new Error(`${it.name || 'Pasted file'} is larger than ${fmtSize(MAX_DATA)}; attach it from disk instead`);
      total += data.length;
      return { name: safeName(it.name || 'pasted'), data, size: data.length };
    }
    const p = String(it?.path || '');
    if (!path.isAbsolute(p)) throw new Error('Attachment path must be absolute');
    let st; try { st = fs.statSync(p); } catch { throw new Error(`Attachment not found: ${p}`); }
    if (!st.isFile()) throw new Error(`${path.basename(p)} is not a file (folders can't be attached)`);
    if (st.size > MAX_FILE) throw new Error(`${path.basename(p)} is larger than ${fmtSize(MAX_FILE)}`);
    total += st.size;
    return { name: safeName(path.basename(p)), src: p, size: st.size };
  });
  if (total > MAX_TOTAL) throw new Error(`Attachments add up to more than ${fmtSize(MAX_TOTAL)}`);
  return out;
}

// ---------------------------------------------------------------- zip (docx, pptx, xlsx, odt, ...)
function readZip(buf) {
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error('not a zip file');
  const count = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  const entries = new Map();
  for (let n = 0; n < count && buf.readUInt32LE(p) === 0x02014b50; n++) {
    const method = buf.readUInt16LE(p + 10), csize = buf.readUInt32LE(p + 20);
    const nlen = buf.readUInt16LE(p + 28), xlen = buf.readUInt16LE(p + 30), clen = buf.readUInt16LE(p + 32);
    const off = buf.readUInt32LE(p + 42);
    const name = buf.toString('utf8', p + 46, p + 46 + nlen);
    entries.set(name, () => {
      const start = off + 30 + buf.readUInt16LE(off + 26) + buf.readUInt16LE(off + 28);
      const raw = buf.subarray(start, start + csize);
      return method === 0 ? raw : zlib.inflateRawSync(raw);
    });
    p += 46 + nlen + xlen + clen;
  }
  return entries;
}
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const decode = (s) => s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e) => e[0] === '#' ? String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : +e.slice(1)) : ENT[e] ?? m);
const xmlText = (xml, para) => decode(xml.replace(para, '\n').replace(/<(w:tab|a:tab|text:tab)\b[^>]*\/>/g, '\t').replace(/<(w:br|a:br|text:line-break)\b[^>]*\/>/g, '\n').replace(/<[^>]+>/g, ''))
  .replace(/\n{3,}/g, '\n\n').trim();
const byNumber = (a, b) => (+a.match(/(\d+)\.xml$/)?.[1] || 0) - (+b.match(/(\d+)\.xml$/)?.[1] || 0);

function officeText(file) {
  const zip = readZip(fs.readFileSync(file));
  const get = (n) => zip.get(n)?.().toString('utf8');
  const names = [...zip.keys()];
  const ext = path.extname(file).toLowerCase();
  if (/^\.(docx|docm|dotx)$/.test(ext)) {
    const parts = ['word/document.xml', ...names.filter((n) => /^word\/(footnotes|endnotes)\.xml$/.test(n))];
    return parts.map((n) => get(n)).filter(Boolean).map((x) => xmlText(x, /<\/w:p>/g)).join('\n\n');
  }
  if (/^\.(pptx|pptm)$/.test(ext)) {
    const slides = names.filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n)).sort(byNumber);
    return slides.map((n, i) => {
      const notes = get(n.replace('slides/slide', 'notesSlides/notesSlide'));
      return `--- Slide ${i + 1} ---\n${xmlText(get(n), /<\/a:p>/g)}${notes ? `\n[Speaker notes] ${xmlText(notes, /<\/a:p>/g)}` : ''}`;
    }).join('\n\n');
  }
  if (/^\.(xlsx|xlsm)$/.test(ext)) {
    const shared = [...(get('xl/sharedStrings.xml') || '').matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => xmlText(m[1], /$^/g));
    const sheetNames = [...(get('xl/workbook.xml') || '').matchAll(/<sheet\b[^>]*name="([^"]*)"/g)].map((m) => decode(m[1]));
    const sheets = names.filter((n) => /^xl\/worksheets\/sheet\d+\.xml$/.test(n)).sort(byNumber);
    return sheets.map((n, i) => {
      const rows = [...get(n).matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)].map((row) => [...row[1].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)].map((c) => {
        const t = /\bt="(\w+)"/.exec(c[1])?.[1], body = c[2] || '';
        const v = /<v>([\s\S]*?)<\/v>/.exec(body)?.[1];
        if (t === 's') return shared[+v] ?? '';
        if (t === 'inlineStr') return xmlText(body, /$^/g);
        return v != null ? decode(v) : '';
      }).join('\t'));
      return `--- Sheet: ${sheetNames[i] || i + 1} ---\n${rows.join('\n')}`;
    }).join('\n\n');
  }
  // OpenDocument
  return xmlText(get('content.xml') || '', /<\/text:(p|h)>/g);
}

// ---------------------------------------------------------------- per-type preparation
async function mediaInfo(file) {
  const out = await run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration,bit_rate:stream=codec_type,codec_name,width,height,sample_rate,channels', '-of', 'json', file], 20000);
  if (!out) return null;
  try {
    const j = JSON.parse(out);
    const dur = Number(j.format?.duration) || 0;
    const v = j.streams?.find((s) => s.codec_type === 'video'), a = j.streams?.find((s) => s.codec_type === 'audio');
    const bits = [dur ? `${Math.floor(dur / 60)}m ${Math.round(dur % 60)}s` : '', v ? `video ${v.codec_name} ${v.width}×${v.height}` : '', a ? `audio ${a.codec_name} ${a.sample_rate} Hz ${a.channels}ch` : ''].filter(Boolean);
    return { duration: dur, text: bits.join(', ') };
  } catch { return null; }
}

async function prepare(abs, rel, kind) {
  const notes = [], extra = [];
  const writeText = (text, suffix, what) => {
    if (!text?.trim()) return false;
    const t = text.length > MAX_TEXT ? text.slice(0, MAX_TEXT) + '\n\n[... truncated ...]' : text;
    fs.writeFileSync(abs + suffix, t);
    extra.push(`${what}: \`${rel}${suffix}\``);
    return true;
  };
  try {
    if (kind === 'image') notes.push('Image: open it with your file-reading tool to see it.');
    else if (kind === 'pdf') {
      notes.push('PDF: read it directly if your tools support PDFs.');
      writeText(await run('pdftotext', ['-layout', abs, '-']), '.txt', 'Text extracted from the PDF');
    } else if (kind === 'ooxml' || kind === 'odf') {
      if (!writeText(officeText(abs), '.txt', 'Text extracted from the document')) notes.push('No text could be extracted from this document.');
    } else if (kind === 'legacy') {
      const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'devhub-conv-'));
      try {
        const target = /\.(ppt|pps|key)$/i.test(abs) ? 'pdf' : /\.(xls|numbers)$/i.test(abs) ? 'csv' : 'txt:Text';
        const ok = await run('soffice', [`-env:UserInstallation=file://${tmp}/profile`, '--headless', '--convert-to', target, '--outdir', tmp, abs], 120000);
        const ext = target.split(':')[0];
        const out = path.join(tmp, path.basename(abs).replace(/\.[^.]+$/, '') + '.' + ext);
        if (ok != null && fs.existsSync(out)) {
          fs.copyFileSync(out, abs + '.' + ext);
          extra.push(`Converted copy (${ext.toUpperCase()}): \`${rel}.${ext}\``);
          if (ext === 'pdf') writeText(await run('pdftotext', ['-layout', out, '-']), '.txt', 'Text extracted from it');
        } else notes.push('Could not convert this legacy format (LibreOffice not available).');
      } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
    } else if (kind === 'audio') {
      const info = await mediaInfo(abs);
      if (info?.text) notes.push(`Audio: ${info.text}.`);
      notes.push('No transcript is included. If you need the content, process it with ffmpeg or a speech-to-text tool if one is installed.');
    } else if (kind === 'video') {
      const info = await mediaInfo(abs);
      if (info?.text) notes.push(`Video: ${info.text}.`);
      const frames = abs + '.frames';
      fs.mkdirSync(frames, { recursive: true });
      const n = 8, fps = info?.duration > 0 ? Math.max(n / info.duration, 0.001) : 1;
      await run('ffmpeg', ['-v', 'error', '-y', '-i', abs, '-vf', `fps=${fps.toFixed(5)},scale='min(1280,iw)':-2`, '-frames:v', String(n), '-q:v', '4', path.join(frames, 'frame-%02d.jpg')], 120000);
      const got = fs.readdirSync(frames).filter((f) => f.endsWith('.jpg')).sort();
      if (got.length) extra.push(`${got.length} frames sampled evenly through the video (images you can look at): ${got.map((f) => `\`${rel}.frames/${f}\``).join(', ')}`);
      else fs.rmSync(frames, { recursive: true, force: true });
      notes.push('The audio track is not transcribed.');
    }
  } catch (e) { notes.push(`Preparing a readable version failed: ${e.message}`); }
  return { notes, extra };
}

// Copy the files into <worktree>/.teamide/attachments/ and return the prompt section.
async function stage(worktree, items, label = '') {
  if (!items?.length) return { section: '', names: [] };
  const dir = path.join(worktree, DIR, label);
  fs.mkdirSync(dir, { recursive: true });
  const lines = [], names = [];
  for (const it of items) {
    let name = it.name, i = 1;
    while (fs.existsSync(path.join(dir, name))) name = it.name.replace(/(\.[^.]*)?$/, (m) => `-${++i}${m}`);
    const abs = path.join(dir, name), rel = path.join(DIR, label, name).split(path.sep).join('/');
    if (it.data) fs.writeFileSync(abs, it.data); else await fs.promises.copyFile(it.src, abs);
    const kind = kindOf(name);
    const { notes, extra } = await prepare(abs, rel, kind);
    names.push(it.name);
    lines.push(`- \`${rel}\` (${fmtSize(it.size)})${notes.length ? ' ' + notes.join(' ') : ''}${extra.map((x) => `\n  - ${x}`).join('')}`);
  }
  const section = `## Attached files\nThe person attached these files. They are in this working directory (relative paths below) and are not part of the repository: read them, but don't commit or move them into the project unless asked to.\n${lines.join('\n')}`;
  return { section, names };
}

const describe = (items) => items.length ? `[Attached: ${items.map((i) => i.name).join(', ')}]`.slice(0, 600) : '';

module.exports = { validate, stage, describe, officeText, readZip, kindOf, DIR };
