import { TINES, STEPS, WIDTH, HEIGHT, FINISHES } from './score.mjs';
import { motif, esc } from './ui.mjs';
import { STRIP, punch, checkCode, FIDUCIALS } from './reader.mjs';
import { linesFor } from './imprint.mjs';

export function stripSvg(pins, bpm) {
  const targets = FIDUCIALS.map(
    ([x, y]) =>
      '<g transform="translate(' +
      x +
      ',' +
      y +
      ')"><circle r="2.69" fill="#151411"/><circle r="1.72" fill="#fff"/><circle r=".92" fill="#151411"/></g>'
  );
  const metadata = Array.from(checkCode(pins, bpm), (bit, i) =>
    bit === '1'
      ? '<rect x="' +
        (STRIP.start + STRIP.spacing * i - 0.74) +
        '" y="1.46" width="1.48" height="1.48" fill="#191713"/>'
      : ''
  );
  const rows = Array.from({ length: TINES }, (_, i) => {
    const y = punch({ step: 0, tine: i })[1];
    return (
      '<path d="M21 ' +
      y +
      'H155" stroke="#a19e95" stroke-width=".11"/>' +
      '<text x="17" y="' +
      (y + 0.5) +
      '" font-size="1.51" fill="#3b3936">' +
      'CDEFGAB'[i % 7] +
      (4 + Math.floor(i / 7)) +
      '</text>'
    );
  });
  const steps = pins[0]?.steps ?? STEPS;
  const ticks = Array.from({ length: steps }, (_, i) => {
    const x = punch({ step: i, tine: 0, steps })[0];
    return '<path d="M' + x + ' 5V36" stroke="#a19e95" stroke-width="' + (i % 2 ? '.08' : '.18') + '"/>';
  });
  const holes = pins.map((pin) => {
    const [x, y] = punch(pin);
    return (
      '<circle cx="' +
      x +
      '" cy="' +
      y +
      '" r=".95" fill="#201e1b"/><circle cx="' +
      x +
      '" cy="' +
      y +
      '" r=".15" fill="white"/>'
    );
  });
  return (
    '<svg class="strip" width="1760" height="410" viewBox="0 0 176 41" xmlns="http://www.w3.org/2000/svg" fill="none">' +
    '<rect width="176" height="41" fill="white"/>' +
    targets.join('') +
    metadata.join('') +
    '<path d="M0 0H176V41H0Z" stroke="#312d29" stroke-width=".28"/>' +
    '<path d="M12 20.5H4m3-3-3 3 3 3" stroke="#232221" stroke-width=".55"/>' +
    '<g font-family="monospace">' +
    rows.join('') +
    ticks.join('') +
    holes.join('') +
    '</g></svg>'
  );
}

export function paperSheet(song, pins, lang) {
  const t = (en, zh) => (lang === 'zh' ? zh : en);
  const draw = (lines) =>
    lines
      .map((line) =>
        line.length === 1
          ? '<circle cx="' + line[0][0] + '" cy="' + line[0][1] + '" r="5" fill="currentColor"/>'
          : '<polyline points="' + line.map((p) => p.join(',')).join(' ') + '"/>'
      )
      .join('');
  const art =
    (song.duet
      ? '<g style="color:' +
        FINISHES[song.duet.finish].ink +
        '" stroke="currentColor">' +
        draw(linesFor(song.duet)) +
        '</g>'
      : '') + draw(linesFor(song));
  return (
    '<div class="print-head"><div class="brand">' +
    motif +
    'Inkchime</div><b>15 / C4 – C6</b></div>' +
    '<svg class="print-art" viewBox="0 0 ' +
    WIDTH +
    ' ' +
    HEIGHT +
    '" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" fill="none">' +
    art +
    '</svg>' +
    '<h1>' +
    esc(song.title) +
    '</h1><div class="print-meta">' +
    pins.length +
    t(' notes', ' 个音符') +
    '  ·  ' +
    song.bpm +
    ' BPM  ·  ' +
    t('C major', 'C 大调') +
    '</div>' +
    '<h2>' +
    t('Punch strip', '音乐纸带') +
    '</h2>' +
    stripSvg(pins, song.bpm) +
    '<div class="print-meta">176 × 41 mm   /   ' +
    t('2 mm row spacing', '2 mm 行距') +
    '   /   ' +
    (pins[0]?.steps > STEPS ? t('2 mm per step', '每格 2 mm') : t('4 mm per step', '每格 4 mm')) +
    '</div>' +
    '<h2>' +
    t('Play it on paper', '如何演奏') +
    '</h2><ol>' +
    '<li>' +
    t(
      'Print A4 at actual size (100%). Check the 50 mm line below with a ruler.',
      '以实际大小（100%）打印在 A4 纸上，用直尺检查下方的 50 mm 校准线。'
    ) +
    '</li>' +
    '<li>' +
    t(
      'Align with a matching 41 mm, 15-note C-major strip. Check the low C edge and punch only the black dots inside the grid.',
      '对齐 41 mm 宽的 15 音 C 大调纸带。核对低音 C 的位置，只在网格内的黑色圆点上打孔。'
    ) +
    '</li>' +
    '<li>' +
    t('Feed the arrow end first. Turn the handle at a steady pace.', '从箭头端送入纸带，匀速摇动手柄。') +
    '</li></ol>' +
    '<p class="read-back">' +
    t(
      'To play this page in Inkchime, choose Photo → Read strip. Photograph the unpunched guide with all four corner targets in frame.',
      '在 Inkchime 中选择“照片 → 读取纸带”。拍摄未打孔的图纸，保留四个角标，即可还原旋律。'
    ) +
    '</p>' +
    '<div class="calibrate">50 mm</div>'
  );
}
