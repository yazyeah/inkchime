import { $, $$, icon, editor, esc } from './ui.mjs';
import {
  FINISHES,
  arrange,
  noteName,
  midiFor,
  cycleTime,
  clamp,
  wrap,
  TINES,
  HEIGHT,
  slotsFor,
} from './score.mjs';
import { DETAIL } from './imprint.mjs';
import { openMusicStudio } from './music-room.mjs';
import { isMusic } from './music-source.mjs';
import { encode, decode, replyTo } from './postcard.mjs';
import { localDrafts, musicOnly, starter, startingPoint, sourceCode, replyId } from './drafts.mjs';
import { sketches } from './sketches.mjs';
import { Player, renderSong, wav, voice } from './sound.mjs';
import { Paper, thumbnail, transportArt } from './paper.mjs';
import { guide, popup, rename, giftForm, exportMenu, letter } from './dialogs.mjs';
import { paperSheet } from './strip.mjs';
import { createStage } from './stage.mjs';
import { flatStage } from './flat.mjs';
import { openScanner } from './scanner.mjs';
import { openStripReader } from './strip-dialog.mjs';
import { mountEnvelope } from './envelope.mjs';
import { constellation } from './starlight.mjs';
import exampleLetter from '../examples/letter.json';

// Keep only the pristine self-contained page. An exported copy contains the
// intended postcard, and cannot inherit a loaded reference image or past edits.
// Optional film companion. Remove its URL before creating the offline gift
// snapshot, including when the companion is embedded as a local data URL.
const web = ['https:', 'http:'].includes(location.protocol);
const feature = document.querySelector('meta[name="inkchime-track"]');
const trackURL = web || feature?.hasAttribute('data-open') ? feature?.content : null;
feature?.remove();
const template = document.documentElement.cloneNode(true);
const langKey = 'inkchime.language';
const params = new URLSearchParams(location.hash.slice(1));
const incoming = params.get('gift') || template.dataset.gift;
const incomingSong = decode(incoming);
const storage = {
  read(key) {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  write(key, value) {
    try {
      localStorage.setItem(key, value);
      return true;
    } catch {
      return false;
    }
  },
};
const launchURL = new URL(location.href);
const startWithTrack =
  !!trackURL && (feature?.hasAttribute('data-open') || launchURL.searchParams.get('paint') === 'trailhead');
const directPaint =
  !incoming &&
  (startWithTrack || ['1', 'orbit'].includes(launchURL.searchParams.get('paint'))) &&
  !launchURL.searchParams.has('watch');
const lang =
  (params.get('lang') || template.dataset.lang || (directPaint ? 'en' : storage.read(langKey))) === 'zh'
    ? 'zh'
    : 'en';
const t = (en, zh) => (lang === 'zh' ? zh : en);
document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en';
let recipient = Boolean(incomingSong?.strokes.length || incomingSong?.duet || incomingSong?.art);
const drafts = localDrafts(storage);
const entry = history.state?.inkchime;
// A language change deliberately restarts the page. Consume its handoff
// exactly once, so the next ordinary refresh restores the original.
const handoff = decode(entry?.continue);
let original = startingPoint(entry?.source, lang, drafts.studio);
let song = recipient ? incomingSong : handoff && !handoff.duet ? musicOnly(handoff) : original;
if (song !== original && !recipient && Number.isInteger(entry?.source)) {
  const item = sketches[entry.source];
  if (item && (song.title === item.en || song.title === item.zh)) song.title = item[lang];
}
let details = {};
let complete = arrange(song),
  pins = complete,
  part = 'both',
  replySource = null;
const player = new Player();
let stage,
  paper,
  envelope,
  night,
  renderRoll,
  tool = 'pen',
  inspector = false,
  separated = false,
  slow = false;
let originalLoop = true,
  gift = false,
  preview = false,
  opened = false,
  dialogKind = '',
  selected = null;
let past = [],
  future = [],
  ticked = -1,
  lastColumn = -1,
  lastLabel = '',
  toastTimer,
  saved = true;
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const clock = () => performance.now() / 1000;
const timecode = (sec) => Math.floor(sec / 60) + ':' + String(Math.floor(sec % 60)).padStart(2, '0');
const action = (name) => $('[data-do="' + name + '"]');
const focusButton = (name) => action(name)?.focus();

$('#app').innerHTML = editor(lang);
const dialog = $('#dialog');
$('#mount').insertAdjacentHTML(
  'beforeend',
  '<div id="labels" aria-hidden="true" hidden><span>' +
    t('Pin barrel', '音针滚筒') +
    '</span><span>' +
    t('4 : 1 gearing', '4 : 1 齿轮组') +
    '</span><span>' +
    t('Steel comb', '钢制音梳') +
    '</span></div>'
);
$('.desk').insertAdjacentHTML(
  'beforeend',
  '<div id="message"><p></p><b></b>' +
    '<button type="button" class="primary" data-do="reply">' +
    icon('PenLine', 16) +
    t('Draw a reply', '画一封回信') +
    '</button></div>'
);
$('header').insertAdjacentHTML(
  'beforeend',
  '<div class="gift-actions"><button class="outline" data-do="return"></button></div>'
);
$('#dialog-x').innerHTML = icon('X');
$('#dialog-x').setAttribute('aria-label', t('Close', '关闭'));

function toast(message) {
  const element = $('#toast');
  element.textContent = message;
  element.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    element.hidden = true;
  }, 3300);
}
function label(btn, symbol, text, size = 18) {
  btn.innerHTML = icon(symbol, size);
  btn.setAttribute('aria-label', text);
  btn.title = text;
}
function rememberSource(continuation, url = location.href) {
  const inkchime = { source: sourceCode(replySource?.original ?? original) };
  if (continuation) inkchime.continue = encode(musicOnly(continuation));
  history.replaceState({ ...history.state, inkchime }, '', url);
}
function save(drawing = song) {
  if (gift || recipient || (!drawing.strokes.length && !drawing.art)) return;
  // A paper import is a complete score. Keep the previous reply draft
  // intact until the user returns to it with Undo.
  if (replySource && !drawing.duet) return;
  const ok = drafts.save(drawing, replySource?.key);
  if (!ok && saved)
    toast(
      t('Storage unavailable. Download a gift to keep this tune.', '浏览器存储不可用，请下载礼物保存作品。')
    );
  saved = ok;
}
function editPoint() {
  return { song, original, draft: pendingDraft() };
}
function change(next, { remember = true, source = original, persist = true } = {}) {
  if (remember) {
    past.push(editPoint());
    if (past.length > 60) past.shift();
    future = [];
  }
  if (source !== original) {
    original = source;
    if (!recipient && !replySource) rememberSource();
  }
  song = next;
  selected = null;
  part = 'both';
  complete = pins = arrange(song);
  if (!pins.length) stop(true);
  if (persist) save();
  refresh();
}
function undo(back) {
  const from = back ? past : future;
  if (!from.length || gift) return;
  (back ? future : past).push(editPoint());
  const point = from.pop();
  if (point.draft && point.draft !== pendingDraft()) save(point.draft);
  change(point.song, { remember: false, source: point.original, persist: false });
}

function pendingDraft() {
  if (!replySource) return drafts.studio;
  if (song.duet && drafts.reply?.source === replySource.key) return drafts.reply.draft;
  return null;
}
function updateRecovery() {
  if (gift) return;
  const row = $(song.duet ? '#duet .label' : '.starters .label');
  for (const other of $$('.draft-action[data-do]')) delete other.dataset.do;
  const button = row.querySelector('.draft-action');
  const base = encode(original);
  const modified = encode(song) !== base;
  const draft = pendingDraft();
  button.hidden = !modified && (!draft || encode(draft) === base);
  row.querySelector('span').hidden = !button.hidden;
  if (button.hidden) return;
  const reset = song.duet ? t('Reset reply', '重置回信') : t('Restore original', '还原原画');
  const resume = song.duet ? t('Resume reply', '继续回信') : t('Resume draft', '继续草稿');
  const title = modified ? reset : resume;
  button.dataset.do = modified ? 'restore-original' : 'resume-draft';
  button.innerHTML = icon(modified ? 'RotateCcw' : 'Undo2', 15) + title;
  button.title = modified
    ? t('Restore the original drawing and music settings. You can undo this.', '还原原画和音乐设置。可撤销。')
    : title + ' · ' + draft.title;
}
function loadSketch(target) {
  if (!target || recipient || gift) return;
  stop(true);
  paper.setPhoto(null);
  action('trace').setAttribute('aria-pressed', 'false');
  mode(false);
  change(target, { persist: false });
  if (document.activeElement === document.body) $('#sketch').focus({ preventScroll: true });
}
function updateTitle() {
  document.title = song.title + ' • Inkchime';
  $('#title').textContent = song.title;
  $('#title').title = song.title;
  $('#info').textContent =
    pins.length +
    t(pins.length === 1 ? ' note' : ' notes', ' 个音符') +
    '  ·  ' +
    cycleTime(song.bpm).toFixed(1) +
    t(' seconds', ' 秒');
  $('#length').textContent = timecode(Math.round(player.period));
}

function updateParts() {
  document.body.classList.toggle('duet', Boolean(song.duet));
  $('#duet').hidden = !song.duet;
  if (!gift)
    $('#desk-title').textContent = inspector
      ? t('Inside the box', '拆解机芯')
      : song.duet
        ? t('Draw a reply', '画一封回信')
        : t('Draw a tune', '画一首歌');
  if (!song.duet) return;
  document.documentElement.style.setProperty('--first', FINISHES[song.duet.finish].ink);
  for (const button of $$('[data-part]')) {
    const name = button.dataset.part;
    const size = partPins(name).length;
    button.querySelector('small').textContent = size;
    button.disabled = !size;
    button.setAttribute('aria-pressed', String(part === name));
  }
}

function partPins(name) {
  return name === 'both' ? complete : complete.filter((p) => Boolean(p.original) === (name === 'original'));
}

function listenTo(name, play = false) {
  if (!song.duet || !partPins(name).length) return;
  part = name;
  pins = partPins(name);
  selected = null;
  if (play && !player.active) player.seek(0);
  refresh();
  if (play && !player.active) togglePlay();
}

function refresh() {
  player.setSong(pins, song.scale, song.bpm * (slow ? 0.25 : 1));
  stage.setSong(song, pins);
  stage.select(selected);
  paper.setSong(song, pins, part);
  document.documentElement.style.setProperty('--ink', FINISHES[song.finish].ink);
  document.documentElement.style.setProperty('--enamel', FINISHES[song.finish].body);
  updateTitle();
  updateParts();
  for (const b of $$('[data-finish]')) {
    b.setAttribute('aria-pressed', String(song.finish === b.dataset.finish));
    b.disabled = b.dataset.finish === song.duet?.finish;
  }
  $('#scale').value = song.scale;
  $('#bpm').value = song.bpm;
  $('#speed').innerHTML = song.bpm + ' <small>BPM</small>';
  $('#bpm').style.setProperty(
    '--p',
    (100 * (song.bpm - Number($('#bpm').min))) / (Number($('#bpm').max) - Number($('#bpm').min)) + '%'
  );
  $$('.starter-grid button').forEach((b, index) => {
    const item = sketches[index];
    const current = JSON.stringify(song.strokes) === JSON.stringify(item.strokes);
    b.setAttribute('aria-pressed', String(current));
    thumbnail(b.firstElementChild, item, current ? FINISHES[song.finish].ink : '#625f56');
  });
  action('undo').disabled = !past.length;
  action('redo').disabled = !future.length;
  updateRecovery();
  for (const name of ['clear', 'export', 'gift', 'play', 'restart', 'night'])
    action(name).disabled = !pins.length;
  action('clear').disabled = !song.strokes.length && !song.art;
  const slots = slotsFor(song),
    density = action('density');
  density.querySelector('span').textContent = String(slots);
  density.disabled = !!song.duet;
  density.setAttribute('aria-pressed', String(slots === DETAIL));
  density.title = song.duet
    ? t('The original sets the note grid.', '取音密度跟随原作。')
    : slots === DETAIL
      ? t('Fine grid · 64 positions. Switch to 32.', '精细取音 · 64 格，点击切换至 32 格。')
      : t('Classic grid · 32 positions. Switch to 64.', '经典取音 · 32 格，点击切换至 64 格。');
  density.setAttribute('aria-label', t('Note density. ', '取音密度。') + density.title);
  action('clear').title = song.duet ? t('Clear reply', '清空回信') : t('Clear sketch', '清空画稿');
  action('clear').setAttribute('aria-label', action('clear').title);
  if (song.duet) action('gift').disabled = !partPins('reply').length;
  $('#empty').hidden = pins.length > 0 || Boolean(paper.photo);
  updateRoll();
  ticked = -1;
  lastColumn = -1;
  if (inspector) selectPin(pins[0] || null);
  syncButtons();
}

function updateRoll() {
  renderRoll = transportArt(
    $('#roll'),
    pins,
    night ? (song.duet ? '#9ad5ff' : '#ffe0a3') : FINISHES[song.finish].ink,
    song.duet && (night ? '#ffc17c' : FINISHES[song.duet.finish].ink)
  );
  ticked = -1;
}
function syncButtons() {
  const playing = player.active;
  label(action('play'), playing ? 'Pause' : 'Play', playing ? t('Pause', '暂停') : t('Play', '播放'), 24);
  action('loop').setAttribute('aria-pressed', String(player.loop));
  label(
    action('sound'),
    player.muted ? 'VolumeX' : 'Volume2',
    player.muted ? t('Enable sound', '开启声音') : t('Mute', '静音'),
    21
  );
  document.body.classList.toggle('playing', playing);
}

function stop(reset = false) {
  player.pause();
  if (reset) player.seek(0);
  syncButtons();
}
function togglePlay() {
  if (!pins.length || (gift && !opened)) return;
  if (player.active) {
    stop();
    return;
  }
  if (player.position >= 1 && !player.loop) player.seek(0);
  player.play();
  syncButtons();
}
function mode(inside) {
  inspector = inside;
  separated = inside;
  slow = false;
  tool = 'pen';
  paper.setMode(inspector, tool);
  $$('[data-mode]').forEach((b) =>
    b.setAttribute('aria-pressed', String((b.dataset.mode === 'pins') === inspector))
  );
  action('pen').setAttribute('aria-pressed', 'true');
  action('erase').setAttribute('aria-pressed', 'false');
  updateParts();
  $('#inspection').hidden = !inside;
  document.body.classList.toggle('inside', inside);
  updateMechanism();
  if (inside) {
    const pin = pins.find((p) => p.phase >= wrap(player.position)) || pins[0];
    if (pin) pick(pin);
  } else selectPin(null);
}
function updateMechanism() {
  stage.view(separated ? 'exploded' : 'studio');
  $('#labels').hidden = !separated || document.body.classList.contains('flat');
  $('#split').textContent = separated ? t('Reassemble', '装回机芯') : t('Explode view', '拆解机芯');
  $('#slow').setAttribute('aria-pressed', String(slow));
  player.setSong(pins, song.scale, song.bpm * (slow ? 0.25 : 1));
  updateTitle();
}
function selectPin(pin) {
  selected = pin;
  stage.select(pin);
  if (!pins.length || !pin) {
    $('#hit-note').textContent = '—';
    $('#hit-freq').textContent = '';
    $('#hit-slot').textContent = '';
    return;
  }
  $('#hit-note').textContent = noteName(pin.tine, song.scale);
  $('#hit-freq').textContent = (440 * 2 ** ((midiFor(pin.tine, song.scale) - 69) / 12)).toFixed(1) + ' Hz';
  $('#hit-slot').textContent = t('Slot ', '时格 ') + (pin.step + 1) + ' / ' + slotsFor(song);
}
function pick(pin) {
  stop();
  player.unlock();
  player.seek(pin.phase);
  selectPin(pin);
  stage.pluck(pin.tine, clock());
  player.strike(pin);
}
function focusMode(enabled) {
  document.body.classList.toggle('focused', enabled);
  label(
    action('focus'),
    enabled ? 'Minimize2' : 'Maximize',
    enabled ? t('Exit focus', '退出沉浸') : t('Focus mode', '沉浸模式')
  );
}
function setView(name) {
  if (separated) {
    separated = false;
    updateMechanism();
  }
  stage.view(name);
  $('#angles').hidden = true;
}

function toggleNight() {
  if (night) {
    night.dispose();
    night = null;
    document.body.classList.remove('night');
    stage.view(separated ? 'exploded' : 'studio');
    updateRoll();
    if (!gift) action('night').focus({ preventScroll: true });
    return;
  }
  if (!pins.length || (gift && !opened) || dialog.open) return;
  document.body.classList.add('night');
  night = constellation(song, pins, toggleNight, t);
  stage.view('night');
  if (!player.active) {
    player.seek(0);
    togglePlay();
  }
  updateRoll();
  window.scrollTo(0, 0);
}

let winding = false;
const manual = {
  stars: toggleNight,
  start() {
    if (gift && !opened) return;
    winding = true;
    player.unlock();
    stop();
  },
  turn(delta) {
    if (!winding) return;
    player.wind(delta, (pin) => {
      stage.pluck(pin.tine, clock());
      if (inspector) selectPin(pin);
    });
  },
  stop() {
    winding = false;
  },
};

let lastPreview = 0,
  lastTine = -1;
const handler = {
  unlock() {
    player.unlock();
    $('#empty').hidden = true;
    lastTine = -1;
  },
  full() {
    toast(t('This cylinder is full. Erase a stroke or start over.', '滚筒已满，请擦除部分线条或重新开始。'));
  },
  commit(strokes) {
    if (strokes === song.strokes) return;
    // An eraser pass must not replace the last recoverable drawing.
    change({ ...song, strokes }, { persist: strokes.length > song.strokes.length });
  },
  pick,
  preview(point) {
    if (player.active) return;
    const tine = Math.round((1 - point[1] / HEIGHT) * (TINES - 1));
    if (tine !== lastTine && (lastTine === -1 || player.now - lastPreview > 0.085)) {
      player.strike({ tine, strength: 0.56 });
      stage.pluck(tine, clock());
      lastTine = tine;
      lastPreview = player.now;
    }
  },
};

function formData() {
  const data = new FormData($('#form'));
  return Object.fromEntries([...data.entries()].map(([name, value]) => [name, value.trim()]));
}
function postcard() {
  return { ...song, ...details };
}
function send(kind) {
  if (dialog.open && dialogKind === 'gift') details = formData();
  const code = encode(postcard());
  if (kind === 'file') {
    const page = template.cloneNode(true);
    page.dataset.gift = code;
    page.dataset.lang = lang;
    download('<!doctype html>\n' + page.outerHTML, 'text/html;charset=utf-8', '.html');
    dialog.close();
    return;
  }
  const url = new URL(location.href);
  url.search = '';
  url.hash = 'gift=' + code + '&lang=' + lang;
  const text = url.href;
  const fallback = () => {
    dialogKind = 'link';
    popup(
      t('Gift link', '礼物链接'),
      '<label>' +
        t('Copy this link', '复制链接') +
        '<textarea readonly rows="4">' +
        esc(text) +
        '</textarea></label>'
    );
    $('#fields textarea').select();
  };
  if (!navigator.clipboard) {
    fallback();
    return;
  }
  navigator.clipboard.writeText(text).then(() => {
    dialog.close();
    toast(t('Gift link copied', '已复制礼物链接'));
  }, fallback);
}
function download(payload, type, suffix) {
  const link = document.createElement('a');
  const url = URL.createObjectURL(new Blob([payload], { type }));
  link.href = url;
  link.download = (song.title.replace(/[\\/:*?"<>|]/g, '-') || 'Inkchime') + suffix;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
function printStrip() {
  dialog.close();
  $('#print').innerHTML = paperSheet(song, pins, lang);
  window.print();
}
function setGift(isPreview) {
  const card = isPreview ? postcard() : song;
  dialog.close();
  stop(true);
  if (part !== 'both') listenTo('both');
  focusMode(false);
  mode(false);
  originalLoop = player.loop;
  player.loop = false;
  gift = true;
  preview = isPreview;
  opened = false;
  document.body.classList.add('gift');
  document.body.classList.remove('unwrapped');
  action('return').innerHTML =
    icon('ArrowLeft', 16) + (preview ? t('Back to edit', '返回编辑') : t('Make my own', '我也来创作'));
  $('#message p').textContent = card.message;
  $('#message b').textContent = card.from ? '— ' + card.from : '';
  action('reply').hidden = Boolean(song.duet);
  $('#desk-title').textContent = card.to ? t('For ', '给 ') + card.to : t('A tune for you', '为你而作');
  $('#wrap').innerHTML = letter(card, t);
  $('#wrap').hidden = false;
  $('#wrap').classList.remove('opening');
  if (card.to.length > 12) $('.address').classList.add('long');
  const cornerPin = (i) => pins[Math.round([0, 0.32, 0.67, 1][i] * (pins.length - 1))];
  envelope = mountEnvelope($('.envelope'), card, {
    touch(i, x) {
      player.unlock();
      player.paperSound(false, (x - 0.5) * 0.68);
      if (i >= 0) player.strike(cornerPin(i), player.now + 0.034, 0.78);
    },
    surprise() {
      // Four corners of the letter hide a little phrase from the sender.
      for (const [slot, i] of [0, 1, 2, 3, 2, 1, 0].entries())
        player.strike(cornerPin(i), player.now + 0.36 + slot * 0.365, 0.68);
    },
  });
  $('.studio').inert = true;
  $('#sketch').inert = true;
  $('footer').inert = true;
  if (paper.photo) {
    heldPhoto = paper.photo;
    paper.photo = null;
    paper.changed = true;
  }
  ticked = -1;
  syncButtons();
  window.scrollTo(0, 0);
}
let heldPhoto = null;
function leaveGift() {
  stop(true);
  envelope?.dispose();
  envelope = null;
  gift = false;
  opened = false;
  player.loop = originalLoop;
  $('.studio').inert = false;
  $('#sketch').inert = false;
  $('footer').inert = false;
  $('#wrap').hidden = true;
  document.body.classList.remove('gift', 'unwrapped');
  if (heldPhoto) {
    paper.setPhoto(heldPhoto);
    heldPhoto = null;
  }
  if (recipient) {
    recipient = false;
    rememberSource(null, location.href.split('#')[0]);
    song = original;
    details = {};
    complete = pins = arrange(song);
    part = 'both';
  }
  mode(false);
  refresh();
  if (preview) {
    dialogKind = 'gift';
    giftForm(postcard(), t, web);
  }
  preview = false;
}

// A gift can become a two-person drawing. Its first layer is immutable.
// Save the new part separately so a visitor never loses a local composition.
function startReply(continuation) {
  if (!gift || !opened || song.duet) return;
  const addressed = replyTo(postcard());
  const blank = musicOnly(addressed);
  const source = replyId(recipient ? addressed : blank);
  replySource = { key: source, song, original, details, past, future, recipient, preview, photo: heldPhoto };
  details = { to: addressed.to, from: addressed.from, message: '' };
  heldPhoto = null;
  stop(true);
  envelope?.dispose();
  envelope = null;
  $('#wrap').hidden = true;
  $('.studio').inert = false;
  $('footer').inert = false;
  player.loop = originalLoop;
  gift = false;
  opened = false;
  preview = false;
  recipient = false;
  $('#sketch').inert = false;
  document.body.classList.remove('gift', 'unwrapped');
  past = [];
  future = [];
  mode(false);
  change(continuation?.duet ? musicOnly(continuation) : blank, {
    remember: false, source: blank, persist: false,
  });
  $('#sketch').focus({ preventScroll: true });
  $('.desk').scrollIntoView({ block: 'nearest', behavior: reduced.matches ? 'instant' : 'smooth' });
}

function endReply() {
  if (!replySource || gift) return;
  stop(true);
  const origin = replySource;
  replySource = null;
  recipient = origin.recipient;
  details = origin.details;
  past = origin.past;
  future = origin.future;
  paper.setPhoto(origin.photo || null);
  action('trace').setAttribute('aria-pressed', String(Boolean(origin.photo)));
  mode(false);
  change(origin.song, { remember: false, source: origin.original, persist: false });
  if (recipient) setGift(false);
  else window.scrollTo(0, 0);
}
function openLetter() {
  if (opened) return;
  player.unlock();
  if (player.muted) player.toggleSound();
  opened = true;
  player.paperSound(true);
  envelope?.open();
  $('#wrap').classList.add('opening');
  setTimeout(
    () => {
      if (!gift || !opened) return;
      envelope?.dispose();
      envelope = null;
      $('#wrap').hidden = true;
      $('.studio').inert = false;
      $('footer').inert = false;
      document.body.classList.add('unwrapped');
      player.play();
      syncButtons();
      focusButton('play');
    },
    envelope?.openingTime ?? (reduced.matches ? 0 : 940)
  );
}

const controls = {
  night: toggleNight,
  language() {
    const next = lang === 'en' ? 'zh' : 'en';
    storage.write(langKey, next);
    const url = new URL(location.href);
    const data = new URLSearchParams(url.hash.slice(1));
    if (replySource && song.duet) {
      data.set('gift', encode(replySource.song));
      data.set('reply', '1');
    }
    data.set('lang', next);
    url.hash = data.toString();
    rememberSource(recipient ? null : song, url.href);
    location.reload();
  },
  help() {
    dialogKind = 'guide';
    guide(t);
  },
  demo() {
    const message = t(exampleLetter.message, '还记得山上有多安静吗？');
    const sample = { ...exampleLetter, message, title: t('Alpine Echo', '山间回响') };
    const code = 'gift=' + encode(sample) + '&lang=' + lang;
    if (location.hash === '#' + code) location.reload();
    else location.hash = code;
  },
  rename() {
    dialogKind = 'rename';
    rename(song, t);
  },
  dismiss() {
    dialog.close();
  },
  gift() {
    if (part !== 'both') listenTo('both');
    dialogKind = 'gift';
    giftForm(postcard(), t, web);
  },
  reply: startReply,
  'end-reply': endReply,
  preview() {
    details = formData();
    setGift(true);
  },
  'reset-gift'() {
    if (!dialog.open || dialogKind !== 'gift') return;
    for (const field of $$('#fields [name]')) field.value = '';
    details = formData();
    action('reset-gift').disabled = true;
    $('#fields [name=to]').focus();
  },
  'save-gift'() {
    send('file');
  },
  'open-letter': openLetter,
  return: leaveGift,
  export() {
    if (part !== 'both') listenTo('both');
    dialogKind = 'export';
    exportMenu(song, t);
  },
  audio() {
    download(wav(renderSong(pins, song.scale, song.bpm)), 'audio/wav', '.wav');
    dialog.close();
  },
  strip() {
    if (song.scale === 'sun') {
      printStrip();
      return;
    }
    dialogKind = 'strip';
    popup(
      t('Paper arrangement', '纸带改编'),
      '<p>' +
        t(
          'This strip has 15 C major positions. Switch to C major to hear the paper version before printing. Undo restores the original tuning.',
          '纸带使用 15 音 C 大调。先切换并试听，确认后再导出纸带。可撤销还原原来的音阶。'
        ) +
        '</p>',
      '<button class="primary" type="button" data-do="arrange">' +
        t('Listen in C major', '试听 C 大调') +
        '</button>'
    );
  },
  arrange() {
    dialog.close();
    stop(true);
    change({ ...song, scale: 'sun' });
    togglePlay();
  },
  pen() {
    tool = 'pen';
    updateTools();
  },
  erase() {
    tool = 'erase';
    updateTools();
  },
  density() {
    if (song.duet || gift) return;
    const next = { ...song };
    if (next.steps === DETAIL) delete next.steps;
    else next.steps = DETAIL;
    change(next);
    toast(
      (next.steps ? t('Fine · 64 positions', '精细 · 64 格') : t('Classic · 32 positions', '经典 · 32 格')) +
        ' · ' +
        pins.length +
        t(' notes', ' 个音符')
    );
  },
  music(file, sampleTrack = false) {
    if (gift || song.duet || dialog.open || night) return;
    stop(true);
    dialogKind = 'music';
    const source = pins.length ? song : starter(0, lang);
    openMusicStudio(
      t,
      source,
      pins.length ? pins : arrange(source),
      {
        trackURL,
        sampleTrack,
        initialStyle:
          sampleTrack || new URL(location.href).searchParams.get('paint') === 'orbit' ? 'O' : null,
        touch(notes) {
          player.unlock();
          notes.forEach((note, i) => player.strike(note, player.now + i * 0.19, 0.8));
        },
        use(next) {
          stop(true);
          paper.setPhoto(null);
          action('trace').setAttribute('aria-pressed', 'false');
          mode(false);
          change(next, { source: next });
          controls.pen();
          togglePlay();
        },
        close() {
          const url = new URL(location.href);
          if (web && url.searchParams.has('paint')) {
            url.searchParams.delete('paint');
            history.replaceState(history.state, '', url);
          }
        },
      },
      file
    );
  },
  trace() {
    if (paper.photo) {
      paper.setPhoto(null);
      action('trace').setAttribute('aria-pressed', 'false');
      $('#empty').hidden = pins.length > 0;
    } else {
      dialogKind = 'scanner';
      openScanner(
        t,
        (line, reference) => {
          stop(true);
          controls.pen();
          paper.setPhoto(reference);
          action('trace').setAttribute('aria-pressed', String(Boolean(reference)));
          const traced = { ...song, strokes: line ? [line] : [] };
          delete traced.art;
          change(traced, { source: line ? traced : original, persist: Boolean(line) });
        },
        toast,
        () => controls.reader(),
        song
      );
    }
  },
  reader() {
    dialogKind = 'reader';
    openStripReader(t, (decoded) => {
      stop(true);
      controls.pen();
      paper.setPhoto(null);
      action('trace').setAttribute('aria-pressed', 'false');
      const restored = {
        ...song,
        title: t('Paper Echo', '纸上回声'),
        scale: 'sun',
        strokes: decoded.strokes,
        bpm: decoded.bpm,
      };
      delete restored.duet;
      delete restored.art;
      delete restored.steps;
      if (decoded.steps === DETAIL) restored.steps = DETAIL;
      change(restored, { source: restored });
      if (replySource) toast(t('Undo to return to your duet.', '点击撤销，返回刚才的合奏。'));
      togglePlay();
    });
  },
  clear() {
    const next = { ...song, strokes: [] };
    delete next.art;
    change(next, { persist: false });
    controls.pen();
  },
  'restore-original'() {
    loadSketch(original);
  },
  'resume-draft'() {
    loadSketch(pendingDraft());
  },
  undo() {
    undo(true);
  },
  redo() {
    undo(false);
  },
  play: togglePlay,
  restart() {
    player.seek(0);
  },
  loop() {
    const p = player.position;
    const before = player.loop;
    player.loop = !before;
    player.seek(before ? wrap(p) : p === 1 ? 0 : p);
    syncButtons();
  },
  sound() {
    player.unlock();
    player.toggleSound();
    syncButtons();
  },
  camera() {
    $('#angles').hidden = !$('#angles').hidden;
  },
  home() {
    setView('studio');
  },
  focus() {
    focusMode(!document.body.classList.contains('focused'));
  },
  in() {
    stage.zoom(1.18);
  },
  out() {
    stage.zoom(1 / 1.18);
  },
  split() {
    separated = !separated;
    updateMechanism();
  },
  slow() {
    slow = !slow;
    updateMechanism();
  },
};
function updateTools() {
  paper.setMode(inspector, tool);
  action('pen').setAttribute('aria-pressed', String(tool === 'pen'));
  action('erase').setAttribute('aria-pressed', String(tool === 'erase'));
}
document.addEventListener('click', (event) => {
  if (!event.target.closest('.cam-hold')) $('#angles').hidden = true;
  const btn = event.target.closest('button');
  if (!btn) return;
  const { do: cmd, mode: target, preset: index, finish, view, part: voice } = btn.dataset;
  if (cmd && Object.hasOwn(controls, cmd)) controls[cmd]();
  else if (voice) listenTo(voice, true);
  else if (target) mode(target === 'pins');
  else if (index !== undefined) {
    stop(true);
    const source = starter(Number(index), lang);
    const sample = { ...source };
    if (!song.steps) delete sample.steps;
    paper.setPhoto(null);
    action('trace').setAttribute('aria-pressed', 'false');
    change(sample, { source, persist: false });
    controls.pen();
  } else if (finish && finish !== song.finish) change({ ...song, finish });
  else if (view) setView(view);
});
$('#form').addEventListener('submit', (event) => {
  event.preventDefault();
  if (dialogKind === 'rename') {
    const field = $('#fields input');
    if (!field.value.trim()) {
      field.focus();
      return;
    }
    change({ ...song, title: field.value.trim() });
    dialog.close();
  } else if (dialogKind === 'gift') send(web ? 'link' : 'file');
});
dialog.addEventListener('click', (e) => {
  if (e.target === dialog) dialog.close();
});
document.addEventListener('keydown', (e) => {
  if (dialog.open || (gift && !opened) || e.target.closest('input, textarea, select')) return;
  if (!e.ctrlKey && !e.metaKey && !e.altKey && !e.repeat && e.code === 'KeyN') {
    toggleNight();
    return;
  }
  if (night && e.key === 'Escape') {
    toggleNight();
    return;
  }
  if (e.key === 'Escape') {
    focusMode(false);
    $('#angles').hidden = true;
  }
  if (!gift && !night && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
    e.preventDefault();
    undo(!e.shiftKey);
  }
  if (e.code === 'Space' && !e.repeat && !e.target.closest('button')) {
    e.preventDefault();
    togglePlay();
  }
});
$('#seek').oninput = (e) => {
  player.seek(Math.min(0.999999, e.target.valueAsNumber / 1000));
  if (inspector) selectPin(pins.find((p) => p.phase >= player.position) || pins[0]);
};
let tempoStart = null;
$('#bpm').oninput = (e) => {
  if (!tempoStart) tempoStart = song;
  song = { ...song, bpm: e.target.valueAsNumber };
  player.setSong(pins, song.scale, song.bpm * (slow ? 0.25 : 1));
  $('#speed').innerHTML = song.bpm + ' <small>BPM</small>';
  e.target.style.setProperty(
    '--p',
    ((song.bpm - Number(e.target.min)) / (e.target.max - e.target.min)) * 100 + '%'
  );
  updateTitle();
};
$('#bpm').onchange = () => {
  if (!tempoStart) return;
  const next = song;
  song = tempoStart;
  tempoStart = null;
  change(next);
};
$('#scale').onchange = (e) => change({ ...song, scale: e.target.value });

function animate(stamp) {
  const now = stamp / 1000,
    active = player.active;
  envelope?.draw(now);
  const position = player.position;
  if (active && !player.loop && position >= 1) stop();
  const phase = player.loop ? wrap(position) : position;
  const col = Math.floor(phase * slotsFor(song) - 0.5);
  if (inspector && active && col !== lastColumn) {
    const hit = pins.find((p) => p.step === col);
    if (hit) selectPin(hit);
    lastColumn = col;
  }
  stage.draw(phase, now, player.period, active);
  night?.draw(phase, now, active);
  paper.paint(phase, active, selected, gift);
  if (ticked !== phase) {
    ticked = phase;
    renderRoll(phase);
    $('#seek').value = Math.round(phase * 1000);
    const label = timecode(phase === 1 ? Math.round(player.period) : player.period * phase);
    if (lastLabel !== label) {
      $('#elapsed').textContent = label;
      lastLabel = label;
    }
  }
  requestAnimationFrame(animate);
}
function fallback() {
  const old = $('#model');
  const flat = old.cloneNode(false);
  old.replaceWith(flat);
  document.body.classList.add('flat');
  $('#gesture').textContent = t('Drag up to play', '向上拖动演奏');
  stage = flatStage(flat, manual);
}
function boot() {
  rememberSource();
  paper = new Paper($('#sketch'), handler);
  try {
    stage = createStage($('#model'), manual);
  } catch {
    fallback();
  }
  mode(false);
  refresh();
  new ResizeObserver(updateRoll).observe($('#roll'));
  if (recipient) {
    setGift(false);
    if (params.get('reply') === '1' && !song.duet) {
      opened = true;
      startReply(handoff);
      const url = new URL(location.href);
      params.delete('reply');
      url.hash = params.toString();
      history.replaceState(history.state, '', url.href);
    }
  } else if (incoming)
    toast(t('This link is incomplete. The studio is ready to use.', '链接不完整，已打开创作室。'));
  document.body.classList.add('ready');
  requestAnimationFrame(animate);
  // Prewarm audio in idle time so a first manual turn sounds immediately.
  const warm = () => {
    for (let i = 0; i < TINES; i++) voice(midiFor(i, song.scale));
  };
  if ('requestIdleCallback' in window) requestIdleCallback(warm, { timeout: 2300 });
  else setTimeout(warm, 400);
}
window.addEventListener('hashchange', () => location.reload());
document.addEventListener('visibilitychange', () => {
  if (document.hidden && player.active) stop();
});
boot();
// A track can be dropped straight onto the sketch desk. Its bytes never
// enter the document snapshot, postcard, network or local draft.
document.addEventListener('dragover', (e) => {
  if (e.dataTransfer?.types.includes('Files')) e.preventDefault();
});
document.addEventListener('drop', (e) => {
  if (!e.dataTransfer?.files.length) return;
  e.preventDefault();
  const file = e.dataTransfer.files[0];
  if (!dialog.open && !document.querySelector('#ink-film[open]') && isMusic(file)) controls.music(file);
});
if (trackURL) document.addEventListener('inkchime:trailhead', () => controls.music(null, true));
if (directPaint) controls.music(null, startWithTrack);
