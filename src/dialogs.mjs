import { $, icon, button, esc, motif } from './ui.mjs';

export function popup(title, contents, footer = '') {
  const dialog = $('#dialog');
  $('#dialog-title').textContent = title;
  $('#fields').innerHTML = contents;
  $('#dialog-actions').innerHTML = footer;
  if (!dialog.open) dialog.showModal();
  const field = dialog.querySelector('#fields input:not([type=file])');
  if (field) field.focus();
}

export function guide(t) {
  const steps = [
    [
      'PenLine',
      t('Sketch from left to right', '从左往右画'),
      t(
        'Higher lines play higher notes. A loop can make a chord. Leave gaps for silence. Photo finds a skyline in a local picture or lets you trace it by hand.',
        '线条越高，音符越高。圆环可以产生和声，空白就是休止。点击照片，可自动识别天际线或手动描摹。'
      ),
    ],
    [
      'FileMusic',
      t('Paint a song', '听曲作画'),
      t(
          'Open music or play your sketch. Choose Peaks, Tide, Bloom or Orbit. Touch the print to hear a note. Save the picture or put its melody in the box. The number below the sketch switches between 64 and 32 positions.',
          '打开音频或 MIDI，也可以播放当前画稿。选择山景、潮汐、繁花或星轨，轻点画面听音符。保存画作，或将旋律放入八音盒。点画板下方的数字切换 64 格和 32 格取音。'
      ),
    ],
    [
      'Rotate3d',
      t('Wind the music box', '摇一摇八音盒'),
      t(
        'Press Play, or drag the drum upwards to pluck each note by hand. Drag the base to look around. The camera menu takes you closer.',
        '点击播放，或向上拖动滚筒手摇演奏。拖动底座调整角度，用相机菜单查看特写。'
      ),
    ],
    [
      'SlidersHorizontal',
      t('Follow one pin', '跟踪一枚音针'),
      t(
        'Open Inside. Pick a dot on the score to find its brass pin, hear its pitch and see the matching tooth. Reassemble the parts and play at quarter speed.',
        '打开拆解模式，点选谱面的音点，寻找对应音针并试听簧片。装回机芯，切换为四分之一速。'
      ),
    ],
    [
      'MailOpen',
      t('Draw a reply', '画一封回信'),
      t(
        'Preview a gift or open one from a friend. Choose Draw a reply. Add a second colour, listen to each part, then send the duet back. The first drawing stays locked.',
        '预览礼物或打开朋友的音乐信，选择“画一封回信”。用另一种颜色作画，分声部试听，再把合奏寄回去。第一幅画会保留。'
      ),
    ],
    [
      'Gift',
      t('Give it away', '把礼物送出去'),
      t(
        'Send a musical letter, save a WAV or print a punch guide. Photo → Read strip plays the printed score. Refresh restores the original sketch and clears the gift fields. Choose Resume draft to return to your drawing.',
        '制作音乐信、导出 WAV 或打印纸带图。用“照片 → 读取纸带”识别纸带。刷新会还原原画并清空礼物表单，点“继续草稿”可找回自己的画稿。'
      ),
    ],
  ];
  popup(
    t('How it works', '玩法'),
    '<div class="directions">' +
      steps
        .map(
          ([symbol, title, copy]) =>
            '<section>' + icon(symbol, 20) + '<div><h3>' + title + '</h3><p>' + copy + '</p></div></section>'
        )
        .join('') +
      '<p class="keys">' +
      t(
        'Space to play · Ctrl/⌘ Z to undo · Arrows and Enter on the sketch pad to add notes. N takes you under the stars.',
        '空格播放 · Ctrl/⌘ Z 撤销 · 聚焦画板后，用方向键和回车添加音符。按 N 进入星空。'
      ) +
      '</p>' +
      '<p class="small">' +
      t('Milky Way data', '银河星表数据') +
      ' · NASA/Goddard Space Flight Center Scientific Visualization Studio. Gaia DR2 · ESA/Gaia/DPAC.</p></div>',
    '<button type="button" class="outline" data-do="demo">' +
      icon('MailOpen', 16) +
      t('Try a letter', '体验来信') +
      '</button>' +
      '<button type="button" class="primary" data-do="dismiss">' +
      t('Got it', '明白了') +
      '</button>'
  );
}

export function rename(song, t) {
  popup(
    t('Name your tune', '作品名称'),
    '<label>' +
      t('Title', '标题') +
      '<input name="title" maxlength="48" required value="' +
      esc(song.title) +
      '"></label>',
    '<button class="primary" type="submit">' + t('Save title', '保存') + '</button>'
  );
  $('#fields input').select();
}

export function giftForm(song, t, web) {
  popup(
    song.duet ? t('Send the duet', '寄回合奏') : t('Send a music box', '送一份八音盒礼物'),
    '<div class="duo"><label>' +
      t('To', '收件人') +
      '<input name="to" autocomplete="off" maxlength="42" placeholder="' +
      t('Someone special', '想念的人') +
      '" value="' +
      esc(song.to) +
      '"></label>' +
      '<label>' +
      t('From', '寄件人') +
      '<input name="from" autocomplete="off" maxlength="42" placeholder="' +
      t('Your name', '你的名字') +
      '" value="' +
      esc(song.from) +
      '"></label></div>' +
      '<label>' +
      t('A note to open with the music', '写一段随音乐展开的话') +
      '<textarea name="message" autocomplete="off" rows="4" maxlength="240" placeholder="' +
      t('Remember the morning we climbed this hill?', '还记得我们爬上这座山的那个清晨吗？') +
      '">' +
      esc(song.message) +
      '</textarea></label>' +
      '<div class="gift-reset"><span>' +
      t('Refreshing clears the names and note.', '刷新后清空姓名与留言。') +
      '</span><button type="button" data-do="reset-gift" title="' +
      t('Clear both names and the note', '清空收件人、寄件人和留言') +
      '">' + icon('RotateCcw', 14) + t('Reset', '重置') + '</button></div>' +
      '<p class="small">' +
      (web
        ? t(
            'The link carries the sketch and message. Anyone with a copy can open it.',
            '画稿和留言保存在链接中，拿到链接的人都可以打开。'
          )
        : t(
            'Save a self-contained HTML gift. Your recipient can open it offline in a browser.',
            '保存为独立 HTML 礼物，对方可以用浏览器离线打开。'
          )) +
      '</p>' +
      (song.duet
        ? ''
        : '<p class="reply-hint">' +
          icon('PenLine', 15) +
          t('The recipient can draw a reply. Try it in Preview.', '收件人可以画一封回信，在预览中试试。') +
          '</p>'),
    '<button type="button" class="outline" data-do="preview">' +
      icon('Eye', 16) +
      t('Preview', '预览') +
      '</button>' +
      (web ? button('save-gift', 'Download', t('Save offline gift', '保存离线礼物')) : '') +
      '<button class="primary" type="submit">' +
      icon(web ? 'Link' : 'Download', 17) +
      (web ? t('Copy gift link', '复制礼物链接') : t('Save gift', '保存礼物')) +
      '</button>'
  );
  const reset = $('#fields [data-do="reset-gift"]');
  const fields = [...document.querySelectorAll('#fields [name]')];
  const sync = () => { reset.disabled = !fields.some((field) => field.value); };
  fields.forEach((field) => field.addEventListener('input', sync));
  sync();
}

export function exportMenu(song, t) {
  const choice = (action, symbol, title, desc) =>
    '<button type="button" class="export-item" data-do="' +
    action +
    '">' +
    icon(symbol, 23) +
    '<span><strong>' +
    title +
    '</strong><small>' +
    desc +
    '</small></span>' +
    icon('ChevronRight', 18) +
    '</button>';
  popup(
    t('Take your tune home', '保存作品'),
    choice(
      'audio',
      'AudioWaveform',
      t('Download audio', '下载音乐'),
      t('Stereo WAV · 48 kHz · one full turn', '立体声 WAV · 48 kHz · 完整一圈')
    ) +
      choice(
        'strip',
        'FileMusic',
        t('Print a punch strip', '打印音乐纸带'),
        song.scale === 'sun'
          ? t('A4 / PDF · 15-note C major · 41 mm', 'A4 / PDF · 15 音 C 大调 · 41 mm')
          : t('Preview a 15-note C major arrangement', '先试听 15 音 C 大调纸带改编版')
      ) +
      choice(
        'reader',
        'FileMusic',
        t('Read a printed strip', '从纸带读回'),
        t('Rebuild the notes from a photo of the guide', '从打孔图照片中还原旋律')
      ) +
      choice(
        'save-gift',
        'MailOpen',
        t('Download a playable gift', '下载可播放的礼物'),
        t('One HTML file with the music box and sketch', '将八音盒与画稿打包到一个 HTML 文件中')
      )
  );
}

export function letter(song, t) {
  return (
    '<div class="envelope-wrap"><div class="address"><small>' +
    t('A music box for', '献给') +
    '</small><h2>' +
    esc(song.to || t('You', '你')) +
    '</h2></div><div class="envelope">' +
    '<i class="back"></i><i class="note">' +
    motif +
    '</i><i class="pocket"></i><i class="flap"></i><i class="seal">' +
    motif +
    '</i>' +
    '<button type="button" class="stamp-button" data-do="open-letter" aria-label="' +
    t('Open the letter. Press 1 to 4 to touch the corners.', '打开信封。数字键 1 到 4 触摸四角。') +
    '"></button></div>' +
    '<button type="button" class="primary" data-do="open-letter">' +
    icon('Play', 16) +
    t('Open & listen', '拆开聆听') +
    '</button>' +
    '<p>' +
    (song.from ? esc(t('From ', '来自 ') + song.from) : esc(song.title)) +
    '</p>' +
    '<small class="fold-hint">' +
    t('Try the corners. Press the wax to open.', '试着轻触信角，按下火漆拆信。') +
    '</small></div>'
  );
}
