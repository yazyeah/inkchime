import {
  Pencil,
  PenLine,
  Eraser,
  Undo2,
  Redo2,
  Trash2,
  Download,
  Gift,
  CircleHelp,
  Maximize,
  Minimize2,
  Camera,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Repeat2,
  Play,
  Pause,
  Volume2,
  VolumeX,
  ChevronDown,
  X,
  Languages,
  ChevronRight,
  MailOpen,
  Rotate3d,
  FileMusic,
  ImagePlus,
  SkipBack,
  ArrowLeft,
  ArrowRight,
  Eye,
  Sparkles,
  Music2,
  SlidersHorizontal,
  AudioWaveform,
  Link,
} from 'lucide';
import { SCALES, FINISHES } from './score.mjs';
import { BPM_MIN, BPM_MAX } from './postcard.mjs';
import { sketches } from './sketches.mjs';

const icons = {
  Pencil,
  PenLine,
  Eraser,
  Undo2,
  Redo2,
  Trash2,
  Download,
  Gift,
  CircleHelp,
  Maximize,
  Minimize2,
  Camera,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Repeat2,
  Play,
  Pause,
  Volume2,
  VolumeX,
  ChevronDown,
  X,
  Languages,
  ChevronRight,
  MailOpen,
  Rotate3d,
  FileMusic,
  ImagePlus,
  SkipBack,
  ArrowLeft,
  ArrowRight,
  Eye,
  Sparkles,
  Music2,
  SlidersHorizontal,
  AudioWaveform,
  Link,
};

export function icon(name, size = 18) {
  const content = icons[name]
    .map(
      ([tag, attrs]) =>
        '<' +
        tag +
        ' ' +
        Object.entries(attrs)
          .map(([key, value]) => key + '="' + value + '"')
          .join(' ') +
        '/>'
    )
    .join('');
  return (
    '<svg aria-hidden="true" width="' +
    size +
    '" height="' +
    size +
    '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' +
    content +
    '</svg>'
  );
}

export const motif =
  '<svg aria-hidden="true" viewBox="0 0 52 46" fill="none" stroke="currentColor" stroke-width="4.5" stroke-linejoin="round" stroke-linecap="round"><path d="M3 27C8 26 11 13 16 13C22 13 12 38 20 38C25 38 27 6 34 6C42 6 28 36 38 34C43 33 45 23 49 22"/></svg>';
export const brand = '<div class="brand">' + motif + 'Inkchime</div>';
export const $ = (selector) => document.querySelector(selector);
export const $$ = (selector) => [...document.querySelectorAll(selector)];
export const esc = (value) =>
  String(value).replace(
    /[&<>"']/g,
    (c) =>
      ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
      })[c]
  );
export const button = (name, symbol, label, extra = '', size = 18) =>
  '<button type="button" class="icon ' +
  extra +
  '" data-do="' +
  name +
  '" aria-label="' +
  label +
  '" title="' +
  label +
  '">' +
  icon(symbol, size) +
  '</button>';

export function editor(lang) {
  const t = (a, b) => (lang === 'zh' ? b : a);
  const items = Object.entries(SCALES)
    .map(([id, s]) => '<option value="' + id + '">' + s[lang] + '</option>')
    .join('');
  const swatches = Object.entries(FINISHES)
    .map(
      ([id, s]) =>
        '<button type="button" class="swatch" data-finish="' +
        id +
        '" style="--paint:' +
        s.body +
        '" title="' +
        s[lang] +
        '" aria-label="' +
        s[lang] +
        '"></button>'
    )
    .join('');
  const starters = sketches
    .map(
      (s, i) =>
        '<button type="button" data-preset="' +
        i +
        '" title="' +
        s[lang] +
        '" aria-label="' +
        s[lang] +
        '"><canvas aria-hidden="true" width="224" height="119"></canvas></button>'
    )
    .join('');
  return [
    '<header>' +
      brand +
      '<nav>' +
      button('language', 'Languages', t('简体中文', 'English')) +
      '<button class="navbtn" data-do="help">' +
      icon('CircleHelp') +
      '<span>' +
      t('How it works', '玩法') +
      '</span></button>' +
      '<i class="sep"></i><button class="navbtn" data-do="export" aria-label="' +
      t('Export', '导出') +
      '">' +
      icon('Download') +
      '<span>' +
      t('Export', '导出') +
      '</span></button>' +
      '<button class="primary" data-do="gift">' +
      icon('Gift') +
      t('Send a gift', '制作礼物') +
      '</button></nav></header>',
    '<main class="studio">',
    '<section class="showroom" aria-label="' + t('Music box', '八音盒') + '">',
    '<div class="hero"><div class="title-block"><div class="title-line"><h1 id="title"></h1>' +
      button('rename', 'Pencil', t('Rename tune', '修改作品名'), 'rename', 16) +
      '</div>' +
      '<div class="metadata" id="info"></div></div>' +
      '<div class="camera-controls"><div class="cam-hold">' +
      button('camera', 'Camera', t('Camera views', '视角')) +
      '<div class="menu" id="angles" hidden>' +
      ['studio', 'overhead', 'detail', 'gears']
        .map(
          (id, i) =>
            '<button data-view="' +
            id +
            '">' +
            t(['Studio', 'From above', 'The comb', 'Gears'][i], ['全景', '俯视', '簧片特写', '传动齿轮'][i]) +
            '</button>'
        )
        .join('') +
      '</div></div>' +
      button('focus', 'Maximize', t('Focus mode', '沉浸模式')) +
      '</div></div>',
    '<div id="mount"><canvas id="model" tabindex="0" role="img" aria-label="' +
      t('Interactive music box. Drag to orbit or turn the crank.', '立体八音盒，拖动调整视角或手摇播放。') +
      '"></canvas></div>',
    '<div class="stage-foot"><div id="finishes" role="group" aria-label="' +
      t('Case color', '八音盒颜色') +
      '">' +
      swatches +
      button('night', 'Sparkles', t('Play under the stars (N)', '星空演奏 (N)'), 'star-key', 16) +
      '</div>' +
      '<div class="hint">' +
      icon('Rotate3d', 16) +
      '<span id="gesture">' +
      t('Drag to orbit · Turn the crank', '拖动旋转 · 手摇演奏') +
      '</span></div>' +
      '<div class="zoom">' +
      button('out', 'ZoomOut', t('Zoom out', '缩小')) +
      button('in', 'ZoomIn', t('Zoom in', '放大')) +
      button('home', 'RotateCcw', t('Reset view', '重置视角')) +
      '</div></div></section>',
    '<section class="desk" aria-label="' + t('Drawing and music controls', '画板和音乐控制') + '">',
    '<div class="desk-top"><h2 id="desk-title">' +
      t('Draw a tune', '画一首歌') +
      '</h2>' +
      '<div class="tabs"><button data-mode="draw">' +
      t('Sketch', '画稿') +
      '</button><button data-mode="pins">' +
      t('Inside', '拆解') +
      '</button></div></div>',
    '<div class="page"><div class="paper"><canvas id="sketch" tabindex="0" role="application" aria-label="' +
      t('Draw a tune. Arrow keys move the pen, Enter adds a dot.', '绘制旋律。用方向键移动，回车落笔。') +
      '"></canvas>' +
      '<div id="empty" hidden>' +
      icon('PenLine', 23) +
      '<span>' +
      t('Draw here to make music', '在这里落笔，听见旋律') +
      '</span></div></div>' +
      '<div class="tools"><div>' +
      button('pen', 'PenLine', t('Draw', '画笔')) +
      button('erase', 'Eraser', t('Erase a stroke', '擦除笔画')) +
      '<i class="sep"></i><button type="button" class="icon trace" data-do="trace" title="' +
      t('Trace a photo', '描摹照片') +
      '">' +
      icon('ImagePlus', 17) +
      '<span>' +
      t('Photo', '照片') +
      '</span></button>' +
      '<button type="button" data-do="density" class="pin-density" aria-label="' +
      t('Note density', '取音密度') +
      '">' +
      icon('AudioWaveform', 15) +
      '<span>64</span></button></div>' +
      '<div>' +
      button('undo', 'Undo2', t('Undo', '撤销')) +
      button('redo', 'Redo2', t('Redo', '重做')) +
      '<i class="sep"></i>' +
      button('clear', 'Trash2', t('Clear sketch', '清空画稿')) +
      '</div></div></div>',
    '<div id="inspection" hidden><div class="reading"><span id="hit-note">—</span><span id="hit-freq"></span><span id="hit-slot"></span></div>' +
      '<p>' +
      t(
        'Pick a pin to hear its steel tine. One turn of the cylinder takes four turns of the handle.',
        '点选音针，试听对应簧片。手柄转四圈，滚筒转一圈。'
      ) +
      '</p>' +
      '<div class="inspect-actions"><button id="split" data-do="split"></button><button id="slow" data-do="slow">' +
      t('¼ speed', '四分之一速') +
      '</button></div></div>' +
      '<div class="starters"><div class="label"><span>' +
      t('Try a sketch', '试试这些画') +
      '</span><button type="button" class="draft-action" hidden></button>' +
      '<button type="button" class="from-music" data-do="music" aria-haspopup="dialog">' +
      icon('FileMusic', 15) +
      t('Paint a song', '听曲作画') +
      icon('ArrowRight', 14) +
      '</button></div>' +
      '<div class="starter-grid">' +
      starters +
      '</div></div>',
    '<div id="duet" hidden><div class="label"><span>' +
      t('Listen to each part', '分声部试听') +
      '</span><button type="button" class="draft-action" hidden></button>' +
      '<button type="button" data-do="end-reply">' +
      icon('ArrowLeft', 14) +
      t('Back to original', '返回原作') +
      '</button></div>' +
      '<div id="voices">' +
      ['original', 'reply', 'both']
        .map(
          (v, i) =>
            '<button data-part="' +
            v +
            '"><i></i>' +
            t(['Original', 'Reply', 'Duet'][i], ['原作', '回信', '合奏'][i]) +
            '<small></small></button>'
        )
        .join('') +
      '</div></div>',
    '<div class="settings"><div class="tempo"><label for="bpm">' +
      t('Tempo', '速度') +
      '</label>' +
      '<div class="tempo-ctrl"><input type="range" autocomplete="off" id="bpm" min="' +
      BPM_MIN +
      '" max="' +
      BPM_MAX +
      '" step="1"><output for="bpm" id="speed"></output></div></div>' +
      '<label class="scale">' +
      t('Scale', '音阶') +
      '<span class="select">' +
      icon('Music2', 16) +
      '<select id="scale" autocomplete="off">' +
      items +
      '</select>' +
      icon('ChevronDown', 15) +
      '</span></label></div>',
    '</section></main>',
    '<footer class="transport"><div class="transport-in"><div class="player">' +
      button('restart', 'SkipBack', t('Restart', '回到开头'), 'skip', 20) +
      button('play', 'Play', t('Play', '播放'), 'play', 24) +
      button('loop', 'Repeat2', t('Loop', '循环'), 'loop', 21) +
      '</div>' +
      '<div class="timecode"><span id="elapsed">0:00</span><div class="scrub"><canvas id="roll" aria-hidden="true"></canvas>' +
      '<input type="range" autocomplete="off" min="0" max="1000" step="1" id="seek" aria-label="' +
      t('Playback position', '播放进度') +
      '"></div><span id="length"></span></div>' +
      '<div class="volume">' +
      button('sound', 'Volume2', t('Mute', '静音'), 'speaker', 21) +
      '</div></div></footer>',
  ].join('');
}
