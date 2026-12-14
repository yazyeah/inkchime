import { encode, decode } from './postcard.mjs';
import { preset, sketches } from './sketches.mjs';
import { DETAIL } from './imprint.mjs';

const studioKey = 'inkchime.draft.1';
const replyKey = 'inkchime.reply.1';

// The studio stores music and drawings. Only a deliberately shared postcard
// should carry the address and note.
export const musicOnly = (song) => ({ ...song, to: '', from: '', message: '' });
export const starter = (index, lang) => ({ ...preset(index, lang), steps: DETAIL });

// Old drafts have no source marker. An erased example is an ordered subset
// of its strokes, even if the last stroke was removed.
export function originalStarter(song) {
  if (!song || song.art || song.duet) return -1;
  return sketches.findIndex((item) => {
    if (song.title !== item.en && song.title !== item.zh) return false;
    let index = 0;
    const originals = item.strokes.map((line) => JSON.stringify(line));
    return song.strokes.every((line) => {
      const found = originals.indexOf(JSON.stringify(line), index);
      index = found + 1;
      return found >= 0;
    });
  });
}

// The current history entry remembers the source, never a destructive edit.
// A new tab can open a clean studio without overwriting another tab's work.
export function startingPoint(source, lang, previous) {
  if (Number.isInteger(source) && source >= 0 && source < sketches.length) return starter(source, lang);
  const imported = decode(source);
  if (imported && !imported.duet && (imported.art || imported.strokes.length)) return musicOnly(imported);
  return starter(Math.max(0, originalStarter(previous)), lang);
}

export function sourceCode(song) {
  const index = originalStarter(song);
  if (index >= 0 && song.strokes.length === sketches[index].strokes.length) return index;
  return encode(musicOnly(song));
}

// Match the same drawing addressed to different people separately. A short
// local lookup key replaces the old copy of the complete addressed source.
export function replyId(blank) {
  let key = 0xcbf29ce484222325n;
  for (const c of encode(blank)) {
    key = BigInt.asUintN(64, (key ^ BigInt(c.charCodeAt(0))) * 0x100000001b3n);
  }
  return 'r1.' + key.toString(16).padStart(16, '0');
}

export function localDrafts(storage) {
  function readMusic(code) {
    const song = decode(code);
    return song && musicOnly(song);
  }
  const old = storage.read(studioKey);
  const studio = readMusic(old);
  if (studio && old !== encode(studio)) storage.write(studioKey, encode(studio));
  let reply = null;
  try {
    const raw = storage.read(replyKey);
    const data = JSON.parse(raw);
    if (data) {
      const original = decode(data.source);
      const source = original ? replyId(original) : data.source;
      const draft = readMusic(data.draft);
      if (draft?.duet && /^r1\.[0-9a-f]{16}$/.test(source)) {
        reply = { source, draft };
        const clean = JSON.stringify({ source, draft: encode(draft) });
        if (clean !== raw) storage.write(replyKey, clean);
      }
    }
  } catch {
    // A broken reply must not prevent opening a letter or a fresh studio.
  }
  return {
    studio: studio?.duet ? null : studio,
    reply,
    save(song, source) {
      const draft = musicOnly(song);
      const code = encode(draft);
      if (source) {
        this.reply = { source, draft };
        return storage.write(replyKey, JSON.stringify({ source, draft: code }));
      }
      this.studio = draft;
      return storage.write(studioKey, code);
    },
  };
}
