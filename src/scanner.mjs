import ridgePhoto from './ridge.webp';
import { $, icon } from './ui.mjs';
import { popup } from './dialogs.mjs';
import { findHorizon, contour } from './horizon.mjs';
import { WIDTH, HEIGHT, arrange, slotsFor, clamp } from './score.mjs';
import { DETAIL } from './imprint.mjs';

const w = 384,
  h = 204;
const validMime = new Set(['image/png', 'image/jpeg', 'image/webp']);

export function openScanner(t, apply, toast, readStrip, song) {
  const dialog = $('#dialog');
  popup(
    t('Trace a skyline', '描绘天际线'),
    '<p class="scan-intro">' +
      t(
        'Tap the ridge to guide the line. Your photo stays on this device.',
        '点击山脊校准轮廓。原图只在本机处理。'
      ) +
      '</p>' +
      '<div id="scanstage"><canvas id="scan" width="1024" height="544" aria-label="' +
      t('Skyline preview', '轮廓预览') +
      '"></canvas></div>' +
      '<div class="scan-options"><button type="button" id="choose">' +
      icon('ImagePlus', 17) +
      t('Your photo', '选择照片') +
      '</button>' +
      '<input type="file" id="user-image" accept="image/png,image/jpeg,image/webp" hidden>' +
      '<button type="button" id="unguided" disabled>' +
      icon('Undo2', 16) +
      t('Undo guide', '撤销锚点') +
      '</button>' +
      '<span id="count"></span></div><p class="small" id="scan-error" role="status"></p>' +
      '<button type="button" id="read-paper">' +
      icon('FileMusic', 17) +
      t('Read strip', '读取纸带') +
      '</button>',
    '<button type="button" class="outline" id="byhand" disabled>' +
      t('Trace by hand', '手动描摹') +
      '</button>' +
      '<button type="button" class="primary" id="use" disabled>' +
      t('Use skyline', '使用轮廓') +
      icon('ArrowRight', 16) +
      '</button>'
  );
  dialog.classList.add('scanning');
  const canvas = $('#scan');
  const ctx = canvas.getContext('2d');
  const photo = document.createElement('canvas');
  photo.width = WIDTH;
  photo.height = HEIGHT;
  const base = photo.getContext('2d');
  let image,
    grid,
    rgba,
    line,
    version = 0,
    raf = 0;
  const guides = [];
  dialog.addEventListener(
    'close',
    () => {
      version++;
      cancelAnimationFrame(raf);
      dialog.classList.remove('scanning');
      image?.close?.();
    },
    { once: true }
  );

  function draw(f) {
    ctx.drawImage(photo, 0, 0);
    ctx.fillStyle = 'rgba(0,0,0,.12)';
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    ctx.beginPath();
    for (let i = 0; i < w * f; i++) ctx.lineTo((i * WIDTH) / (w - 1), (grid[i] * HEIGHT) / (h - 1));
    ctx.strokeStyle = '#32160c88';
    ctx.lineWidth = 8;
    ctx.lineJoin = 'round';
    ctx.stroke();
    ctx.strokeStyle = '#ffde70';
    ctx.lineWidth = 4.8;
    ctx.stroke();
    for (const [x, y] of guides) {
      ctx.beginPath();
      ctx.arc((x * WIDTH) / (w - 1), (y * HEIGHT) / (h - 1), 9, 0, Math.PI * 2);
      ctx.fillStyle = '#ed492e';
      ctx.fill();
      ctx.strokeStyle = 'white';
      ctx.lineWidth = 3;
      ctx.stroke();
    }
    if (f < 1) {
      ctx.fillStyle = '#fffc';
      ctx.fillRect(f * WIDTH - 1, 0, 2, HEIGHT);
    }
  }
  function update(animate = false) {
    grid = findHorizon(rgba, w, h, guides);
    line = contour(grid, h, slotsFor(song) === DETAIL);
    const count = arrange({ ...song, art: undefined, strokes: [line] }).length;
    $('#count').textContent = count + t(' notes', ' 个音符');
    $('#unguided').disabled = guides.length === 0;
    cancelAnimationFrame(raf);
    const start = performance.now();
    if (!animate || matchMedia('(prefers-reduced-motion: reduce)').matches) {
      draw(1);
      return;
    }
    const sweep = (now) => {
      const phase = clamp((now - start) / 1100, 0, 1);
      draw(phase);
      if (phase < 1) raf = requestAnimationFrame(sweep);
    };
    raf = requestAnimationFrame(sweep);
  }
  async function load(file) {
    const ticket = ++version;
    $('#scan-error').textContent = '';
    $('#byhand').disabled = $('#use').disabled = true;
    try {
      if (file && (!validMime.has(file.type) || file.size > 20 * 1024 * 1024)) throw new Error('file');
      let bitmap;
      if (file) bitmap = await createImageBitmap(file);
      else {
        const sample = new Image();
        sample.src = ridgePhoto;
        await sample.decode();
        bitmap = await createImageBitmap(sample);
      }
      if (ticket !== version) {
        bitmap.close();
        return;
      }
      image?.close?.();
      image = bitmap;
      const scale = Math.max(WIDTH / bitmap.width, HEIGHT / bitmap.height);
      const x = (WIDTH - bitmap.width * scale) / 2,
        y = (HEIGHT - bitmap.height * scale) / 2;
      base.fillStyle = 'white';
      base.fillRect(0, 0, WIDTH, HEIGHT);
      base.drawImage(bitmap, x, y, bitmap.width * scale, bitmap.height * scale);
      const sample = document.createElement('canvas');
      sample.width = w;
      sample.height = h;
      const context = sample.getContext('2d');
      context.drawImage(photo, 0, 0, w, h);
      rgba = context.getImageData(0, 0, w, h).data;
      guides.length = 0;
      update(true);
    } catch {
      if (ticket === version)
        $('#scan-error').textContent = t(
          'Choose a JPG, PNG or WebP under 20 MB.',
          '请选择 20 MB 以内的 JPG、PNG 或 WebP。'
        );
    } finally {
      if (ticket === version) $('#byhand').disabled = $('#use').disabled = !image;
    }
  }
  canvas.addEventListener('click', (e) => {
    if (!line) return;
    const rect = canvas.getBoundingClientRect();
    if (guides.length >= 12) guides.shift();
    guides.push([
      Math.round(((e.clientX - rect.left) * (w - 1)) / rect.width),
      Math.round(((e.clientY - rect.top) * (h - 1)) / rect.height),
    ]);
    update();
  });
  $('#unguided').onclick = () => {
    guides.pop();
    update();
  };
  $('#choose').onclick = () => $('#user-image').click();
  $('#read-paper').onclick = () => {
    dialog.addEventListener('close', readStrip, { once: true });
    dialog.close();
  };
  $('#user-image').onchange = (e) => {
    if (e.target.files[0]) load(e.target.files[0]);
    e.target.value = '';
  };
  $('#use').onclick = () => {
    apply(line, null);
    dialog.close();
  };
  $('#byhand').onclick = () => {
    apply(null, image);
    image = null;
    dialog.close();
    toast(
      t('Draw on the photo. Tap the image tool to hide it.', '在图片上描画。再次点击图片按钮可移除图片。')
    );
  };
  load();
}
