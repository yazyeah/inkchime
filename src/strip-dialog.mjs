import { $, icon } from './ui.mjs';
import { popup } from './dialogs.mjs';
import { scanStrip, projection, punch, STRIP } from './reader.mjs';
import { stripSvg } from './strip.mjs';
import { preset } from './sketches.mjs';
import { score } from './score.mjs';

// Pull a readable, front-facing preview out of the actual photograph.
// The checksum is always evaluated on the original image before this step.
function straighten(data, corners) {
  const sheet = document.createElement('canvas');
  const density = 7,
    w = (sheet.width = density * STRIP.width),
    h = (sheet.height = density * STRIP.height);
  const ctx = sheet.getContext('2d');
  const output = ctx.createImageData(w, h);
  const map = projection(corners);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const [a, b] = map((x + 0.5) / density, (y + 0.5) / density);
      const u = Math.round(a),
        v = Math.round(b);
      if (u < 0 || v < 0 || u >= data.width || v >= data.height) continue;
      const i = 4 * (u + v * data.width),
        j = 4 * (x + y * w);
      for (let k = 0; k < 4; k++) output.data[j + k] = data.data[i + k];
    }
  ctx.putImageData(output, 0, 0);
  return sheet;
}

function showPlate(canvas, image, result, data, animate) {
  const w = data.width;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fbfbf9';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const factor = Math.min(canvas.width / image.width, canvas.height / image.height);
  const x = (canvas.width - image.width * factor) / 2,
    y = (canvas.height - image.height * factor) / 2;
  ctx.drawImage(image, x, y, image.width * factor, image.height * factor);
  if (!result) return;
  const screen = ([u, v]) => [x + (u * factor * image.width) / w, y + (v * factor * image.width) / w];
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#dd4829';
  for (const corner of result.corners) {
    ctx.beginPath();
    ctx.arc(...screen(corner), 9, 0, 2 * Math.PI);
    ctx.stroke();
  }
  const before = document.createElement('canvas');
  before.width = canvas.width;
  before.height = canvas.height;
  before.getContext('2d').drawImage(canvas, 0, 0);
  const flat = straighten(data, result.corners);
  const size = (canvas.width - 52) / STRIP.width;
  const top = (canvas.height - STRIP.height * size) / 2;
  const started = performance.now();
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  function reveal(now) {
    const elapsed = animate && !reduced ? Math.max(0, now - started) : 2200;
    ctx.drawImage(before, 0, 0);
    const a = Math.min(1, Math.max(0, (elapsed - 550) / 320));
    ctx.save();
    ctx.globalAlpha = a;
    ctx.fillStyle = '#f6f4ed';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.shadowBlur = 18;
    ctx.shadowOffsetY = 7;
    ctx.shadowColor = '#3e301724';
    ctx.drawImage(flat, 26, top, size * STRIP.width, size * STRIP.height);
    ctx.restore();
    const sweep = Math.max(0, Math.min(1, (elapsed - 870) / 1000));
    const x = 26 + STRIP.width * sweep * size;
    ctx.fillStyle = '#dd4829';
    for (const pin of result.pins) {
      const [u, v] = punch(pin);
      if (26 + u * size > x) continue;
      ctx.beginPath();
      ctx.arc(26 + u * size, top + v * size, size * 1.07, 0, 2 * Math.PI);
      ctx.fill();
    }
    if (sweep > 0 && sweep < 1) ctx.fillRect(x - 2, top - 10, 4, STRIP.height * size + 20);
    if (sweep < 1) canvas.motion = requestAnimationFrame(reveal);
  }
  reveal(started);
  return (showOriginal) => {
    cancelAnimationFrame(canvas.motion);
    if (showOriginal) ctx.drawImage(before, 0, 0);
    else reveal(started + 2200);
  };
}

export function openStripReader(t, apply) {
  const dialog = $('#dialog');
  popup(
    t('Read a strip', '读取纸带'),
    '<p>' +
      t(
        'Photograph the printed guide before punching. Keep the four corner targets in view.',
        '拍下还未打孔的纸带图，确保四个角标清晰可见。'
      ) +
      '</p>' +
      '<div class="plate"><canvas width="1284" height="435" id="reader"></canvas></div>' +
      '<div class="scan-options"><button type="button" id="pick-strip">' +
      icon('ImagePlus', 17) +
      t('Choose photo', '选择照片') +
      '</button>' +
      '<input type="file" accept="image/png,image/jpeg,image/webp" id="strip-file" hidden>' +
      '<button type="button" id="try-strip">' +
      t('Try example', '试用样图') +
      '</button>' +
      '<button type="button" id="view-strip" hidden></button></div>' +
      '<p class="small" id="read-state" role="status"></p>',
    '<button type="button" class="primary" id="load-strip" disabled>' +
      t('Use tune', '使用旋律') +
      icon('ArrowRight', 15) +
      '</button>'
  );
  dialog.classList.add('scanning');
  const preview = $('#reader');
  const status = $('#read-state');
  const use = $('#load-strip');
  let decoded = null,
    version = 0;
  dialog.addEventListener(
    'close',
    () => {
      version++;
      cancelAnimationFrame(preview.motion);
      dialog.classList.remove('scanning');
    },
    { once: true }
  );

  async function read(file) {
    const ticket = ++version;
    cancelAnimationFrame(preview.motion);
    const view = $('#view-strip');
    view.hidden = true;
    decoded = null;
    status.textContent = t('Looking for the four targets…', '正在查找四个角标…');
    use.disabled = true;
    let image;
    try {
      if (!file) {
        const sample = preset(2);
        const svg = stripSvg(score(sample.strokes), sample.bpm);
        image = new Image();
        image.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
        await image.decode();
      } else {
        if (file.size > 20 * 1024 * 1024 || !['image/png', 'image/jpeg', 'image/webp'].includes(file.type))
          throw new Error();
        image = await createImageBitmap(file);
      }
      if (ticket !== version) return;
      const c = document.createElement('canvas');
      const scale = Math.min(1, 2240 / Math.max(image.width, image.height));
      const w = (c.width = Math.round(image.width * scale)),
        h = (c.height = Math.round(image.height * scale));
      const ctx = c.getContext('2d');
      ctx.drawImage(image, 0, 0, w, h);
      const data = ctx.getImageData(0, 0, w, h);
      decoded = scanStrip(data.data, w, h);
      const compare = showPlate(preview, image, decoded, data, Boolean(file));
      if (decoded) {
        if (file) {
          let original = false;
          view.hidden = false;
          view.textContent = t('See original', '查看原图');
          view.onclick = () => {
            original = !original;
            compare(original);
            view.textContent = original ? t('See notes', '查看音符') : t('See original', '查看原图');
          };
        }
        use.disabled = false;
        status.textContent =
          (file ? '' : t('Example · ', '样图 · ')) +
          t('Checksum verified', '校验通过') +
          ' · ' +
          decoded.pins.length +
          t(' notes', ' 个音符') +
          ' · ' +
          decoded.bpm +
          ' BPM';
      } else
        status.textContent = t(
          'Couldn’t verify the notes. Crop closer to the strip, keep all four targets visible and try again.',
          '无法校验音符。请裁到纸带附近并保留四个角标，再试一次。'
        );
    } catch {
      if (ticket === version)
        status.textContent = t(
          'Choose a JPG, PNG or WebP under 20 MB.',
          '请选择 20 MB 以内的 JPG、PNG 或 WebP。'
        );
    } finally {
      image?.close?.();
    }
  }
  $('#pick-strip').onclick = () => $('#strip-file').click();
  $('#strip-file').onchange = (e) => {
    if (e.target.files[0]) read(e.target.files[0]);
    e.target.value = '';
  };
  $('#try-strip').onclick = () => read();
  use.onclick = () => {
    if (decoded) {
      apply(decoded);
      dialog.close();
    }
  };
  read();
}
