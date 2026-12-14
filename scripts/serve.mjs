import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import './build.mjs';

const port = Number(process.env.PORT || 4173);
const html = await readFile(new URL('../dist/index.html', import.meta.url));
const sample = await readFile(new URL('../dist/media/trailhead.wav', import.meta.url));
const server = createServer((req, res) => {
  const path = req.url.split('?')[0];
  if (!['GET', 'HEAD'].includes(req.method)) {
    res.writeHead(405, { Allow: 'GET, HEAD' }).end();
    return;
  }
  if (path === '/media/trailhead.wav') {
    res.writeHead(200, { 'Content-Type': 'audio/wav', 'Content-Length': sample.length });
    res.end(req.method === 'HEAD' ? undefined : sample);
    return;
  }
  if (!['/', '/index.html'].includes(path)) {
    res.writeHead(404).end('Not found');
    return;
  }
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache' });
  res.end(req.method === 'HEAD' ? undefined : html);
});
server.listen(port, '127.0.0.1', () => console.log('Inkchime • http://127.0.0.1:' + server.address().port));
