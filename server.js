const https = require('https');
const http  = require('http');
const fs    = require('fs');
const path  = require('path');

const PORT = process.env.PORT || 3443;
const IS_LOCAL = !process.env.PORT;

const mime = {
  '.html': 'text/html; charset=utf-8',
  '.css':  'text/css',
  '.js':   'application/javascript',
  '.png':  'image/png',
  '.jpg':  'image/jpeg',
  '.ico':  'image/x-icon',
  '.mp3':  'audio/mpeg',
  '.mp4':  'video/mp4',
};

const ROOT = __dirname;

function handler(req, res) {
  let rel;
  try { rel = decodeURIComponent(req.url.split('?')[0]); }
  catch (e) { res.writeHead(400); res.end('Bad request'); return; }
  if (rel === '/') rel = '/index.html';

  // Jen soubory uvnitř hry: žádné ../, skryté složky ani TLS klíč
  const filePath = path.join(ROOT, rel);
  const inside   = path.relative(ROOT, filePath);
  if (inside.startsWith('..') || path.isAbsolute(inside)
      || inside.split(path.sep).some(p => p.startsWith('.')) || /\.(key|pem)$/i.test(inside)) {
    res.writeHead(404); res.end('Not found'); return;
  }

  const ext = path.extname(filePath);
  fs.readFile(filePath, (err, data) => {
    if (err) { res.writeHead(404); res.end('Not found'); return; }
    res.writeHead(200, { 'Content-Type': mime[ext] || 'text/plain', 'Cache-Control': 'no-store' });
    res.end(data);
  });
}

if (IS_LOCAL) {
  // Lokálně — HTTPS s self-signed certem (kvůli DeviceOrientation)
  try {
    const ssl = { key: fs.readFileSync('cert.key'), cert: fs.readFileSync('cert.pem') };
    https.createServer(ssl, handler).listen(PORT, () => {
      console.log(`\n  VOID RUNNER: https://localhost:${PORT}\n`);
    });
    // HTTP → HTTPS redirect
    http.createServer((req, res) => {
      res.writeHead(301, { Location: `https://localhost:${PORT}${req.url}` });
      res.end();
    }).on('error', () => {}).listen(3000);
  } catch(e) {
    http.createServer(handler).listen(PORT, () => {
      console.log(`\n  VOID RUNNER: http://localhost:${PORT}\n`);
    });
  }
} else {
  // OCP / produkce — plain HTTP, SSL řeší ingress
  http.createServer(handler).listen(PORT, '0.0.0.0', () => {
    console.log(`VOID RUNNER listening on port ${PORT}`);
  });
}
