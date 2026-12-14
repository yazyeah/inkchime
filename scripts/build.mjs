import { build } from 'esbuild';
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const base = new URL('../', import.meta.url);
const read = (path) => readFile(new URL(path, base), 'utf8');
const root = fileURLToPath(base);
const prod = new URL('dist/', base);
const portable = process.argv.includes('--portable');
const options = {
  absWorkingDir: root,
  bundle: true,
  write: false,
  minify: true,
  charset: 'utf8',
  target: ['es2022'],
  legalComments: 'none',
};

const [template, js, css] = await Promise.all([
  read('src/index.html'),
  build({
    ...options,
    entryPoints: ['src/main.mjs'],
    format: 'iife',
    platform: 'browser',
    loader: { '.webp': 'dataurl', '.bin': 'binary' },
  }),
  build({
    ...options,
    stdin: {
      contents:
        '@import "./src/style.css";@import "./src/letter.css";@import "./src/devices.css";@import "./src/night.css";@import "./src/music-room.css";',
      resolveDir: root,
      loader: 'css',
    },
    loader: { '.woff2': 'dataurl' },
  }),
]);

// The share-by-file feature reuses the production HTML. Bundle the complete
// runtime, including locally licensed fonts and attribution, in that file.
const packages = [
  'three',
  'lucide',
  '@fontsource-variable/bricolage-grotesque',
  '@fontsource-variable/dm-sans',
  '@fontsource/ibm-plex-mono',
];
const licenses = await Promise.all(
  packages.map(async (name) => name + '\n' + (await read('node_modules/' + name + '/LICENSE')))
);
const notices = licenses.join('\n\n').replaceAll('*/', '* /').replaceAll('</script', '<\\/script');
const html = template
  .replace('/*__STYLE__*/', () => css.outputFiles[0].text)
  .replace('/*__SCRIPT__*/', () => js.outputFiles[0].text + '\n/*\n' + notices + '\n*/');
// Static demo input. Only "Try Trailhead" and its deep link fetch this.
// Offline letters contain the whole instrument and no audio attachment.
await mkdir(new URL('media/', prod), { recursive: true });
await copyFile(new URL('examples/Trailhead.wav', base), new URL('media/trailhead.wav', prod));
await writeFile(new URL('index.html', prod), html);
if (portable) {
  const folder = new URL('submission/', base);
  await mkdir(folder, { recursive: true });
  await writeFile(new URL('Inkchime.html', folder), html);
}
console.log(
  'Inkchime • ' +
    Math.round(Buffer.byteLength(html) / 1024) +
    ' KiB • dist/index.html' +
    (portable ? ' + submission/Inkchime.html' : '')
);
