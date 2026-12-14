import { readMidi } from './midi.mjs';
import { musicFromNotes, musicFromPins, analysePcm } from './melody.mjs';
import { RATE, voice, renderSong, wav } from './sound.mjs';
import { clamp } from './score.mjs';

export const audioTypes = 'audio/*,.mp3,.m4a,.aac,.ogg,.opus,.flac,.wav,.webm,.mid,.midi';
export const isMusic = (file) =>
  !!file &&
  (file.type.startsWith('audio/') || /\.(?:mp3|m4a|aac|ogg|opus|flac|wav|webm|midi?)$/i.test(file.name));
const wait = () => new Promise((resolve) => setTimeout(resolve, 0));
export function boxAudio(pins, scale, bpm) {
  return new Blob([wav(renderSong(pins, scale, bpm))], { type: 'audio/wav' });
}
export function studioSource(song, pins) {
  return {
    name: song.title,
    model: musicFromPins(pins, song.scale, song.bpm),
    original: boxAudio(pins, song.scale, song.bpm),
    saved: song.strokes.length ? null : song.art,
    type: 'studio',
  };
}

function pcmWav(track, rate) {
  const raw = new ArrayBuffer(44 + track.length * 2),
    view = new DataView(raw);
  const word = (i, n) => view.setUint16(i, n, true),
    dword = (i, n) => view.setUint32(i, n, true);
  const tag = (at, s) => [...s].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
  tag(0, 'RIFF');
  dword(4, raw.byteLength - 8);
  tag(8, 'WAVE');
  tag(12, 'fmt ');
  dword(16, 16);
  word(20, 1);
  word(22, 1);
  dword(24, rate);
  dword(28, rate * 2);
  word(32, 2);
  word(34, 16);
  tag(36, 'data');
  dword(40, raw.byteLength - 44);
  let peak = 0.25;
  for (const x of track) peak = Math.max(peak, Math.abs(x));
  const gain = (0.94 * 32767) / peak;
  for (let i = 0; i < track.length; i++) view.setInt16(44 + i * 2, Math.round(gain * track[i]), true);
  return new Blob([raw], { type: 'audio/wav' });
}

// MIDI files contain events, not recorded sound. Use the instrument's
// decaying steel tines to audition them, keeping their actual onset times.
async function renderMidi({ events, duration }, { cancelled, progress }) {
  const rate = RATE / 2;
  if (duration * rate > 36e6 || events.length > 60000) throw Error('large');
  const pcm = new Float32Array(Math.ceil((duration + 0.04) * rate));
  let then = performance.now();
  for (const [i, note] of events.entries()) {
    const sound = voice(clamp(note.midi, 21, 108));
    const start = Math.round(note.time * rate),
      count = Math.min(
        pcm.length - start,
        Math.floor(sound.length / 2),
        Math.round((0.6 + note.length) * rate)
      );
    for (let j = 0; j < count; j++) {
      const gain = note.velocity * Math.min(1, (count - j) / 410);
      pcm[start + j] += 0.5 * (sound[j * 2] + sound[j * 2 + 1]) * gain;
    }
    if (performance.now() - then > 28) {
      progress(i / events.length);
      await wait();
      if (cancelled()) throw Error('cancel');
      then = performance.now();
    }
  }
  return pcmWav(pcm, rate);
}

export async function localSource(file, hooks) {
  if (!isMusic(file)) throw Error('type');
  if (!file.size) throw Error('silent');
  // Bound peak memory on mobile when both the encoded and decoded files live.
  if (file.size > 192 * 1024 * 1024) throw Error('large');
  const bytes = await file.arrayBuffer();
  if (hooks.cancelled()) throw Error('cancel');
  const head = new Uint8Array(bytes, 0, Math.min(4, bytes.byteLength));
  if (String.fromCharCode(...head) === 'MThd' || /\.midi?$/i.test(file.name)) {
    if (bytes.byteLength > 16 * 1024 * 1024) throw Error('large');
    const midi = readMidi(bytes);
    const model = musicFromNotes(midi.events, midi.duration, midi.bpm);
    const original = await renderMidi(midi, hooks);
    return { name: file.name, type: 'midi', model, original };
  }
  // The low rate buffer is only for the analyser. Listening uses the user's
  // original file directly, so the preview retains its stereo image.
  const context = new OfflineAudioContext(1, 1, 16000);
  const audio = await context.decodeAudioData(bytes);
  if (hooks.cancelled()) throw Error('cancel');
  if (audio.length > 36e6) throw Error('large');
  const left = audio.getChannelData(0);
  if (audio.numberOfChannels >= 2) {
    const right = audio.getChannelData(1);
    for (let i = 0; i < left.length; i++) left[i] = 0.65 * left[i] + 0.35 * right[i];
  }
  const model = await analysePcm(left, audio.sampleRate, hooks);
  return { name: file.name, type: 'audio', model, original: file };
}
