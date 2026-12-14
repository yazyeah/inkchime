// Standard MIDI format 0/1. A single tempo map puts note-on events from all
// tracks on the same clock. The caller supplies the local audition voice.
export function readMidi(input) {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  const data = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let cursor = 0,
    limit = bytes.length;
  function requireBytes(n) {
    if (n < 0 || cursor + n > limit) throw Error('midi');
  }
  function byte() {
    requireBytes(1);
    return bytes[cursor++];
  }
  function word() {
    requireBytes(2);
    cursor += 2;
    return data.getUint16(cursor - 2);
  }
  function long() {
    requireBytes(4);
    cursor += 4;
    return data.getUint32(cursor - 4);
  }
  function sig(value) {
    if (long() !== value) throw Error('midi');
  }
  function variable() {
    let value = 0;
    for (let i = 0; i < 4; i++) {
      const b = byte();
      value = value * 128 + (b & 127);
      if (!(b & 128)) return value;
    }
    throw Error('midi');
  }
  sig(0x4d546864);
  const length = long();
  if (length < 6 || length > bytes.length - 8) throw Error('midi');
  const format = word(),
    count = word(),
    division = word();
  if (format > 1 || !count || !division || division & 0x8000) throw Error('midi');
  cursor = 8 + length;
  const tempo = [],
    notes = [];
  let endTick = 0;
  for (let track = 0; track < count; track++) {
    sig(0x4d54726b);
    const size = long();
    requireBytes(size);
    limit = cursor + size;
    let tick = 0,
      last = 0;
    const held = new Map();
    while (cursor < limit) {
      tick += variable();
      let status = byte();
      if (status < 128) {
        if (!last) throw Error('midi');
        cursor--;
        status = last;
      }
      if (status === 255 || status === 240 || status === 247) {
        const type = status === 255 ? byte() : -1;
        const n = variable();
        requireBytes(n);
        if (type === 81 && n === 3) {
          const micros = bytes[cursor] * 65536 + bytes[cursor + 1] * 256 + bytes[cursor + 2];
          if (micros > 0) tempo.push({ tick, micros });
          if (tempo.length > 100000) throw Error('large');
        }
        cursor += n;
        if (type === 47) break;
        continue;
      }
      if (status >= 240) throw Error('midi');
      last = status;
      const type = status >> 4,
        chan = status & 15,
        pitch = byte(),
        velocity = type === 12 || type === 13 ? 0 : byte();
      if (pitch > 127 || velocity > 127) throw Error('midi');
      if (type !== 8 && type !== 9) continue;
      const key = chan * 128 + pitch;
      if (held.has(key)) {
        held.get(key).end = tick;
        held.delete(key);
      }
      if (type === 9 && velocity) {
        const note = { tick, chan, midi: pitch, velocity: velocity / 127 };
        notes.push(note);
        held.set(key, note);
      }
      if (notes.length > 60000) throw Error('large');
    }
    endTick = Math.max(endTick, tick);
    for (const n of held.values()) {
      n.end = Math.max(n.tick + division / 2, tick);
      endTick = Math.max(endTick, n.end);
    }
    cursor = limit;
    limit = bytes.length;
  }
  if (!notes.length) throw Error('silent');
  tempo.sort((a, b) => a.tick - b.tick);
  const map = [{ tick: 0, micros: 500000, time: 0 }];
  for (const e of tempo) {
    const before = map.at(-1);
    map.push({ ...e, time: before.time + ((e.tick - before.tick) * before.micros) / 1e6 / division });
  }
  function seconds(tick) {
    let lo = 0,
      hi = map.length;
    while (lo + 1 < hi) {
      const mid = Math.floor(0.5 * (lo + hi));
      if (map[mid].tick <= tick) lo = mid;
      else hi = mid;
    }
    const entry = map[lo];
    return entry.time + ((tick - entry.tick) * entry.micros) / 1e6 / division;
  }
  const pitched = notes.some((n) => n.chan !== 9);
  const melodic = notes.filter((n) => n.chan !== 9 || !pitched);
  const events = melodic
    .map((n) => {
      const time = seconds(n.tick);
      return {
        midi: n.midi,
        velocity: n.velocity,
        time,
        length: Math.max(0.05, seconds(n.end ?? n.tick + division / 2) - time),
      };
    })
    .sort((a, b) => a.time - b.time || b.midi - a.midi);
  const last = events.at(-1);
  const duration = Math.max(0.5, last.time + Math.max(0.24, last.length), seconds(endTick));
  if (duration > 7200) throw Error('large');
  const firstTick = melodic.reduce((first, n) => Math.min(first, n.tick), Infinity);
  let bpm = 6e7 / (map.findLast((e) => e.tick <= firstTick)?.micros ?? 500000);
  while (bpm > 136) bpm /= 2;
  while (bpm < 48) bpm *= 2;
  return { events, duration, bpm: Math.round(bpm) };
}
