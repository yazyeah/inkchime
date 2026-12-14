import { $, icon, motif } from './ui.mjs';
import { popup } from './dialogs.mjs';
import { arrange, cycleTime, clamp, noteName } from './score.mjs';
import { DETAIL } from './imprint.mjs';
import { brushSignal, makePrint, musicFromPins, phraseWindow, waveform } from './melody.mjs';
import { paintPrint, easel } from './music-art.mjs';
import { audioTypes, boxAudio, studioSource, localSource } from './music-source.mjs';

const time = (value) => Math.floor(value / 60) + ':' + String(Math.floor(value % 60)).padStart(2, '0');
const fixed = (n, a = 0, b = 1) => clamp(n, a, b);
function clock(value) {
  const n = Math.round(value);
  return time(n);
}
function waveCanvas(canvas, values, fraction) {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const w = canvas.width,
    h = canvas.height;
  ctx.clearRect(0, 0, w, h);
  const n = Math.min(values.length, Math.ceil(w / 7)),
    spacing = w / n;
  for (let i = 0; i < n; i++) {
    const start = Math.floor((i * values.length) / n),
      end = Math.floor(((i + 1) * values.length) / n);
    let peak = 0;
    for (let k = start; k < end; k++) peak = Math.max(peak, values[k]);
    const height = 5 + peak * (h - 9);
    ctx.fillStyle = i / n <= fraction ? '#d64e2b' : '#c5bfae';
    ctx.beginPath();
    ctx.roundRect(spacing * (i + 0.5), h / 2 - height / 2, Math.max(2, spacing * 0.58), height, 3);
    ctx.fill();
  }
  const x = fixed(w * fraction, 2, w - 2);
  ctx.fillStyle = '#bc3b1e';
  ctx.fillRect(x - 1.6, 0, 3.2, h);
}

export function openMusicStudio(t, song, pins, actions, file) {
  const dialog = $('#dialog');
  const styles = [
    ['R', t('Peaks', '山景'), t('First light', '越过群山'), 'poppy'],
    ['T', t('Tide', '潮汐'), t('High tide', '听见潮汐'), 'iris'],
    ['G', t('Bloom', '繁花'), t('Wild bloom', '花开时分'), 'kelp'],
    ['O', t('Orbit', '星轨'), t('Night orbit', '星轨来信'), 'iris'],
  ];
  const q = (id) => document.getElementById('music-' + id);
  const styleButtons = styles
    .map(
      ([key, name]) =>
        '<button type="button" data-print="' +
        key +
        '" aria-pressed="false"><canvas width="154" height="82" aria-hidden="true"></canvas>' +
        name +
        '</button>'
    )
    .join('');
  const controls = [
    '<div id="music-picture">',
    '<button type="button" id="music-art" aria-label="' +
      t('Play a note from the picture', '点击画面，弹奏这里的音符') +
      '"><canvas id="music-canvas" width="1536" height="816"></canvas></button>',
    '<button type="button" id="music-peek" hidden aria-pressed="false"></button>',
    '<span id="music-spark" hidden></span>',
    '<div id="music-loading" role="status" hidden>' + motif + '<span></span></div>',
    '<div id="music-blank" hidden>' +
      icon('Music2', 26) +
      t('A quiet passage. Move the start point.', '这段没有听到音符，试着移动起点。') +
      '</div>',
    '<div id="music-drop" hidden>' +
      icon('FileMusic', 28) +
      t('Drop your song here', '把音乐拖到这里') +
      '</div></div>',
    '<div id="music-panel">',
    '<div id="music-details">',
    '<div class="music-name">' + icon('Music2', 15) + '<b id="music-title"></b></div>',
    '<span id="music-notes">' + icon('AudioWaveform', 15) + '<span></span></span>',
    '<select id="music-scope" hidden aria-label="' +
      t('Song section', '绘制范围') +
      '"><option value="whole">' +
      t('Whole song', '整曲') +
      '</option><option value="phrase">' +
      t('16 beats', '16 拍片段') +
      '</option></select>',
    '<button id="music-example" type="button" hidden>' +
      icon('Music2', 15) +
      t('Try Trailhead', '试试影片原曲') +
      '</button>',
    '<button type="button" id="music-compare" aria-pressed="false">' +
      icon('AudioWaveform', 15) +
      '<span></span></button>',
    '</div>',
    '<div id="music-excerpt" hidden><label for="music-at">' +
      t('Start at', '起点') +
      '</label><input type="range" step=".05" min="0" id="music-at"><output for="music-at" id="music-from"></output></div>',
    '<div id="music-player">',
    '<button id="music-play" type="button"></button>',
    '<div class="music-wave"><canvas id="music-wave" aria-hidden="true" width="1140" height="60"></canvas>',
    '<input id="music-seek" aria-label="' +
      t('Position in the music', '播放位置') +
      '" type="range" min="0" max="1" step=".0001" value="0"></div>',
    '<span id="music-time"></span></div>',
    '<p id="music-status" role="status"></p>',
    '</div>',
  ].join('');
  const footer =
    '<div class="print-choices" role="group" aria-label="' +
    t('Painting style', '画风') +
    '">' +
    styleButtons +
    '</div>' +
    '<div class="music-actions"><button type="button" id="music-save">' +
    icon('Download', 16) +
    t('Save PNG', '保存 PNG') +
    '</button>' +
    '<button type="button" id="music-apply">' +
    t('Use in box', '放入八音盒') +
    icon('ArrowRight', 16) +
    '</button></div>';
  dialog.classList.add('music-room');
  popup(t('Paint a song', '听曲作画'), controls, footer);
  const head = $('#dialog-title');
  head.insertAdjacentHTML('afterbegin', motif);
  $('#dialog-x').insertAdjacentHTML(
    'beforebegin',
    '<div id="music-import"><button type="button" id="music-open">' +
      icon('FileMusic', 17) +
      '<span>' +
      t('Open music', '选一首曲子') +
      '</span></button><input type="file" accept="' +
      audioTypes +
      '" id="music-file" hidden></div>'
  );
  const art = q('canvas'),
    paper = easel(art),
    panel = q('panel'),
    wave = q('wave');
  const current = q('title'),
    message = q('status'),
    load = q('loading'),
    scope = q('scope'),
    seek = q('seek'),
    excerpt = q('excerpt'),
    slider = q('at');
  const compare = q('compare'),
    play = q('play'),
    use = q('apply'),
    save = q('save'),
    drop = q('drop');
  const peek = q('peek'),
    blank = q('blank'),
    notes = q('notes'),
    reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const buttons = [...dialog.querySelectorAll('[data-print]')];
  const source = studioSource(song, pins);
  const life = new AbortController(),
    signal = life.signal;
  let input = source,
    style = actions.initialStyle || source.saved?.[0] || 'R',
    print = '',
    arrangement = null,
    paperPins = [];
  let from = 0,
    span = source.model.duration,
    box = false,
    part = false,
    waveData = [],
    ratio = 0;
  let audio = null,
    url = '',
    pending = false,
    job = 0,
    drawToken = 0,
    redrawToken = 0,
    flareTimer,
    ready = false,
    prevTick = -1;
  let flavor = 'start',
    wake = 0,
    finishedView = false,
    express;
  const started = () => audio && !audio.paused && !audio.ended;
  const redraw = () => {
    if (ready) show(ratio, ratio > 0 || started(), true);
  };
  art.addEventListener('contextrestored', redraw, { signal });
  reduced.addEventListener('change', redraw, { signal });
  function togglePeek(on) {
    finishedView = on;
    peek.setAttribute('aria-pressed', String(on));
    peek.innerHTML = on
      ? icon('PenLine', 14) + t('Watch brush', '观看笔触')
      : icon('Eye', 15) + t('Full picture', '看全图');
  }
  peek.onclick = () => {
    togglePeek(!finishedView);
    redraw();
  };
  const baseTime = () => (box ? 0 : from);
  const period = () => (box ? cycleTime(arrangement.bpm) : span);
  function mutedNote() {
    message.classList.remove('music-problem');
    message.textContent =
      input.type === 'studio'
        ? t(
            'Drop audio or MIDI here. Your music stays on this device.',
            '拖入音频或 MIDI 即可作画。音乐只在本机处理。'
          )
        : paperPins.length +
          t(
            ' notes on 15 tines. Your original stays on this device.',
            ' 个音符 · 15 音八音盒改编，原曲只保留在本机。'
          );
  }
  function fail(e) {
    const info = {
      short: t('Choose a longer recording.', '音频过短，请换一段长一些的录音。'),
      silent: t('No notes here. Try another passage or file.', '这里没听到音符，请选择其他片段或文件。'),
      type: t('Choose an audio or MIDI file.', '请选择音频或 MIDI 文件。'),
      midi: t(
        'Try a standard type 0 or 1 MIDI file with beat timing.',
        '请选择按拍计时的 0 型或 1 型 MIDI 文件。'
      ),
      large: t(
        'This file is too large for local decoding. Try a shorter clip.',
        '这首曲子过大，请换一个短片段。'
      ),
      play: t('Press play to hear this track.', '请点击播放来试听。'),
      sample: t(
        'The film song is unavailable. Try again or open a file.',
        '影片原曲暂时无法加载，请重试或选择本机音乐。'
      ),
      save: t('Could not save this print. Try closing other tabs.', '画作保存失败，请关闭其他标签页后重试。'),
    };
    message.classList.add('music-problem');
    message.textContent =
      info[e.message] ||
      t('Could not read this file. Try MP3, WAV or MIDI.', '读取失败，请尝试 MP3、WAV 或 MIDI。');
  }
  function busy(value) {
    pending = value;
    load.hidden = !value;
    dialog.setAttribute('aria-busy', String(value));
    for (const el of [scope, slider]) el.disabled = value;
    q('example').disabled = value;
    for (const el of [...buttons, play, compare, seek, save, use]) el.disabled = value || !ready;
    q('art').disabled = peek.disabled = value || !ready;
    blank.hidden = value || ready;
    if (value) load.querySelector('span').textContent = t('Listening…', '正在听曲…');
  }
  function setPlay(next) {
    if (flavor === next && play.firstChild) return;
    flavor = next;
    const state = {
      start: ['Play', t('Play & paint', '播放作画')],
      again: ['RotateCcw', t('Paint again', '再画一次')],
      pause: ['Pause', t('Pause', '暂停')],
      resume: ['Play', t('Resume', '继续')],
    };
    const [symbol, label] = state[next];
    play.innerHTML = '<i>' + icon(symbol, 16) + '</i><span>' + label + '</span>';
    play.setAttribute('aria-label', label);
  }
  function show(t, ink = true, force = false) {
    ratio = fixed(t);
    const frame = Math.floor(ratio * period() * 60);
    if (!force && prevTick === frame) return;
    prevTick = frame;
    const canWatch = ink && ratio < 1 && !reduced.matches;
    if (peek.hidden === canWatch) peek.hidden = !canWatch;
    paper.render(ratio, canWatch && !finishedView, express?.(ratio));
    if (!seek.matches(':active')) seek.value = String(ratio);
    const label = time(ratio * period()) + ' / ' + clock(period());
    if (q('time').textContent !== label) {
      q('time').textContent = label;
      seek.setAttribute('aria-valuetext', label);
    }
    waveCanvas(wave, waveData, ratio);
  }
  function stop() {
    cancelAnimationFrame(drawToken);
    wake++;
    if (!audio) return;
    audio.pause();
    if (ratio > 0 && ratio < 1) setPlay('resume');
    else setPlay(ratio >= 1 ? 'again' : 'start');
  }
  function finish() {
    stop();
    show(1, false, true);
    setPlay('again');
  }
  function tick() {
    if (!audio || signal.aborted || audio.paused) return;
    const t = (audio.currentTime - baseTime()) / period();
    if (t >= 0.99999 || audio.ended) {
      finish();
      return;
    }
    show(t);
    drawToken = requestAnimationFrame(tick);
  }
  function disposeAudio() {
    stop();
    if (audio) {
      audio.onended = null;
      audio.onerror = null;
      audio.removeAttribute('src');
      audio.load();
      audio = null;
    }
    if (url) URL.revokeObjectURL(url);
    url = '';
  }
  function loadAudio(reset = 0) {
    disposeAudio();
    const blob = box ? boxAudio(paperPins, arrangement.scale, arrangement.bpm) : input.original;
    url = URL.createObjectURL(blob);
    const el = (audio = new Audio());
    el.preload = 'auto';
    el.src = url;
    el.onended = finish;
    el.onerror = () => {
      if (audio === el) {
        stop();
        fail(Error('decode'));
      }
    };
    setPlay(reset ? 'resume' : 'start');
    const model = box ? musicFromPins(paperPins, arrangement.scale, arrangement.bpm) : input.model;
    const frames =
      part && !box
        ? model.frames
            .filter((f) => f.time >= from && f.time < from + span)
            .map((f) => ({ ...f, time: f.time - from }))
        : model.frames;
    waveData = waveform({ frames, duration: period() }, 184);
    express = brushSignal(frames, period(), model.exact);
    compare.hidden = input.type === 'studio';
    q('example').hidden = !compare.hidden || !actions.trackURL;
    notes.hidden = !compare.hidden || !q('example').hidden;
    notes.querySelector('span').textContent = paperPins.length + t(' notes', ' 个音符');
    compare.setAttribute('aria-pressed', String(box));
    compare.querySelector('span').textContent = box
      ? t('Hear source', '试听原曲')
      : t('Hear box', '试听八音盒');
    current.textContent = input.name;
    current.title = input.name;
    show(reset, reset > 0, true);
  }
  async function start() {
    if (!audio || !ready || pending) return;
    if (ratio >= 0.9999) ratio = 0;
    audio.currentTime = baseTime() + period() * ratio;
    const selected = audio,
      ticket = ++wake;
    setPlay('pause');
    try {
      await selected.play();
      if (ticket !== wake || selected !== audio || signal.aborted) return;
      cancelAnimationFrame(drawToken);
      tick();
    } catch (e) {
      if (ticket !== wake || signal.aborted || e.name === 'AbortError') return;
      stop();
      show(0, false, true);
      fail(Error('play'));
    }
  }
  function toggle() {
    if (started()) stop();
    else start();
  }
  function generate() {
    // The film's piano phrase is in C. Keep it consistent across drafts until Use in box.
    const scale = input.example ? 'sun' : song.scale;
    const code = input.saved
      ? style + input.saved.slice(1)
      : makePrint(input.model, style, scale, from, from + span);
    print = code;
    const variant = styles.find((item) => item[0] === style);
    const title = input.type === 'studio' ? song.title : variant[2];
    const bpm = span >= cycleTime(136) && span <= cycleTime(48) ? Math.round(960 / span) : input.model.bpm;
    arrangement = { ...song, title, bpm, scale, finish: variant[3], steps: DETAIL, art: code, strokes: [] };
    if (input.type === 'studio' && !song.steps) delete arrangement.steps;
    delete arrangement.duet;
    paperPins = arrange(arrangement);
    paper.prepare(code);
    for (const b of buttons) {
      b.setAttribute('aria-pressed', String(style === b.dataset.print));
      const art = b.dataset.print + code.slice(1);
      if (b.cache !== art) {
        paintPrint(b.querySelector('canvas'), art);
        b.cache = art;
      }
    }
    ready = !!paperPins.length;
    use.disabled = !ready;
  }

  function chooseTrack(data) {
    const before = { input, from, span, part, box, style };
    if (data.example) style = 'O';
    input = data;
    box = part = false;
    from = 0;
    span = data.model.duration;
    const best = phraseWindow(data.model);
    try {
      generate();
    } catch (e) {
      ({ input, from, span, part, box, style } = before);
      throw e;
    }
    scope.hidden = span <= best.span + 0.75;
    scope.value = 'whole';
    slider.max = String(span - best.span);
    slider.value = String(best.from);
    excerpt.hidden = true;
    togglePeek(false);
    mutedNote();
    loadAudio();
  }
  const example = Symbol('Trailhead');
  const loadExample = async () => {
    try {
      const response = await fetch(actions.trackURL, { signal, credentials: 'omit' });
      if (!response.ok) throw Error();
      return new File([await response.blob()], 'Trailhead.wav', { type: 'audio/wav' });
    } catch {
      throw Error('sample');
    }
  };
  q('example').onclick = () => openFile(example);
  async function openFile(track) {
    if (!track) return;
    const request = ++job;
    const cancelled = () => request !== job || signal.aborted;
    if (redrawToken) windowChange();
    stop();
    busy(true);
    await new Promise((r) => requestAnimationFrame(r));
    try {
      const sample = track === example;
      if (sample) track = await loadExample();
      if (cancelled()) return;
      const data = await localSource(track, {
        cancelled,
        progress: (v) => {
          if (!cancelled())
            load.querySelector('span').textContent =
              t('Listening', '正在听曲') + ' · ' + Math.floor(v * 100) + '%';
        },
      });
      if (cancelled()) return;
      chooseTrack({ ...data, example: sample });
      busy(false);
      if (!reduced.matches) start();
    } catch (e) {
      if (cancelled()) return;
      busy(false);
      fail(e);
    }
  }
  function windowChange() {
    clearTimeout(redrawToken);
    redrawToken = 0;
    stop();
    part = scope.value === 'phrase';
    excerpt.hidden = !part;
    from = part ? Number(slider.value) : 0;
    span = part ? cycleTime(input.model.bpm) : input.model.duration;
    q('from').textContent = time(from);
    box = false;
    try {
      generate();
      loadAudio();
      mutedNote();
      busy(false);
    } catch (e) {
      ready = false;
      busy(false);
      fail(e);
    }
  }
  scope.onchange = windowChange;
  slider.oninput = () => {
    stop();
    q('from').textContent = time(Number(slider.value));
    clearTimeout(redrawToken);
    redrawToken = setTimeout(windowChange, 120);
  };
  slider.onchange = () => {
    if (redrawToken) windowChange();
  };
  for (const b of buttons)
    b.onclick = () => {
      if (!ready || style === b.dataset.print) return;
      style = b.dataset.print;
      generate();
      show(ratio, ratio > 0, true);
    };
  play.onclick = toggle;
  compare.onclick = () => {
    if (!ready) return;
    box = !box;
    loadAudio();
    start();
  };
  let resume = false;
  seek.onpointerdown = () => {
    resume = started();
    stop();
  };
  seek.oninput = () => {
    if (!audio || pending || !ready) return;
    const progress = Number(seek.value);
    audio.currentTime = baseTime() + period() * progress;
    show(progress, true, true);
    if (!started()) setPlay(progress >= 1 ? 'again' : progress > 0 ? 'resume' : 'start');
  };
  seek.onpointerup = seek.onpointercancel = () => {
    if (resume) start();
    resume = false;
  };
  seek.onkeydown = (e) => {
    if (!['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
    e.preventDefault();
    seek.value = String(fixed(ratio + (e.key === 'ArrowLeft' ? -1 : 1) / period()));
    seek.oninput();
  };
  q('open').onclick = () => q('file').click();
  q('file').onchange = (event) => {
    const f = event.target.files[0];
    event.target.value = '';
    openFile(f);
  };
  const showDrop = (e) => {
    if (!e.dataTransfer?.types.includes('Files')) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
    drop.hidden = false;
  };
  dialog.addEventListener('dragenter', showDrop, { signal });
  dialog.addEventListener('dragover', showDrop, { signal });
  dialog.addEventListener(
    'dragleave',
    (e) => {
      if (!dialog.contains(e.relatedTarget)) drop.hidden = true;
    },
    { signal }
  );
  dialog.addEventListener(
    'drop',
    (e) => {
      e.preventDefault();
      e.stopPropagation();
      drop.hidden = true;
      openFile(e.dataTransfer.files[0]);
    },
    { signal }
  );
  q('art').onclick = (e) => {
    if (!ready || pending) return;
    const rect = art.getBoundingClientRect();
    const p = e.detail ? fixed((e.clientX - rect.left) / rect.width) : 0.5;
    const y = e.detail ? fixed((e.clientY - rect.top) / rect.height) : 0.5;
    const seal = p > 0.93 && y > 0.83;
    const distance = (n) =>
      style === 'O'
        ? Math.hypot(n.x - 1024 * p, n.y - 544 * y)
        : Math.abs(n.phase - p) + Math.abs(n.y / 544 - y) * 0.023;
    const pin = paperPins.reduce((prev, n) => (distance(n) < distance(prev) ? n : prev), paperPins[0]);
    actions.touch(
      seal
        ? [0, 0.33, 0.67, 0.99, 0.67, 0.33, 0].map((v) => paperPins[Math.round((paperPins.length - 1) * v)])
        : [pin]
    );
    const badge = q('spark');
    badge.hidden = false;
    badge.style.left = fixed(p, 0.09, 0.91) * 100 + '%';
    badge.style.top = fixed(y, 0.2, 0.94) * 100 + '%';
    badge.textContent = seal ? '✦  ♫  ✦' : noteName(pin.tine, arrangement.scale);
    clearTimeout(flareTimer);
    flareTimer = setTimeout(
      () => {
        badge.hidden = true;
      },
      seal ? 1330 : 660
    );
  };
  save.onclick = () => {
    if (!ready || pending) return;
    const canvas = document.createElement('canvas');
    canvas.width = 4096;
    canvas.height = 2176;
    save.disabled = true;
    try {
      paintPrint(canvas, print);
      const title = 'Inkchime-' + { R: 'Peaks', T: 'Tide', G: 'Bloom', O: 'Orbit' }[style] + '.png';
      canvas.toBlob((blob) => {
        canvas.width = canvas.height = 1;
        if (signal.aborted) return;
        save.disabled = pending || !ready;
        if (!blob) {
          fail(Error('save'));
          return;
        }
        const a = document.createElement('a'),
          imageURL = URL.createObjectURL(blob);
        a.download = title;
        a.href = imageURL;
        document.body.append(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(imageURL), 20000);
      }, 'image/png');
    } catch {
      save.disabled = false;
      fail(Error('save'));
    }
  };
  use.onclick = () => {
    if (!ready || pending) return;
    disposeAudio();
    dialog.close();
    actions.use(arrangement);
  };
  dialog.addEventListener(
    'keydown',
    (e) => {
      if (e.key === ' ' && !e.target.closest('button,input,select')) {
        e.preventDefault();
        if (!e.repeat) toggle();
      }
    },
    { signal }
  );
  document.addEventListener(
    'visibilitychange',
    () => {
      if (document.hidden) stop();
    },
    { signal }
  );
  dialog.addEventListener(
    'close',
    () => {
      life.abort();
      job++;
      clearTimeout(flareTimer);
      clearTimeout(redrawToken);
      disposeAudio();
      q('import')?.remove();
      dialog.classList.remove('music-room');
      dialog.removeAttribute('aria-busy');
      panel.replaceChildren();
      $('#fields').replaceChildren();
      $('#dialog-actions').replaceChildren();
      actions.close();
    },
    { once: true }
  );
  chooseTrack(source);
  busy(false);
  q('open').focus({ preventScroll: true });
  if (file) openFile(file);
  else if (actions.sampleTrack && actions.trackURL) openFile(example);
}
