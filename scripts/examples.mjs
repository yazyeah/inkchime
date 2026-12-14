import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { arrange } from '../src/score.mjs';
import { renderSong, wav } from '../src/sound.mjs';
import { encode } from '../src/postcard.mjs';

const load = (name) => readFile(new URL('../' + name, import.meta.url), 'utf8');
const folder = new URL('../submission/', import.meta.url);
await mkdir(folder, { recursive: true });
const hostMeta = '<meta name="inkchime-track" content="media/trailhead.wav">';
const hosted = await load('dist/index.html');
if (!hosted.includes(hostMeta)) throw new Error('Missing film sample metadata');
const app = hosted.replace(hostMeta, '');
for (const [slug, filename] of [
  ['letter', 'Open-a-letter'],
  ['duet', 'Hear-the-duet'],
]) {
  const song = JSON.parse(await load('examples/' + slug + '.json'));
  if (slug === 'duet') {
    const performance = renderSong(arrange(song), song.scale, song.bpm);
    await writeFile(new URL('Alpine-Echo.wav', folder), Buffer.from(wav(performance)));
  }
  const html = app.replace(
    '<html lang="en">',
    '<html lang="en" data-gift="' + encode(song) + '" data-lang="en">'
  );
  if (html === app) throw new Error('No template root');
  await writeFile(new URL(filename + '.html', folder), html);
}
// This one copy can replay the film's original input without a connection.
// The studio drops the sample before taking its export snapshot.
const sample = (await readFile(new URL('../examples/Trailhead.wav', import.meta.url))).toString('base64');
const meta = '<meta name="inkchime-track" data-open content="data:audio/wav;base64,' + sample + '">';
await writeFile(
  new URL('Paint-Trailhead.html', folder),
  app.replace('</head>', () => meta + '</head>')
);
console.log('Prepared the two portable example letters and the film song.');
