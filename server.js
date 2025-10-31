// Simple static server to preview the app in a browser
// Serves files under ./src with index at ./src/html/index.html
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, 'src');
const INDEX = path.join(ROOT, 'html', 'index.html');
const PORT = process.env.PORT ? Number(process.env.PORT) : 5173;

function getContentType(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  switch (ext) {
    case '.html': return 'text/html; charset=utf-8';
    case '.css': return 'text/css; charset=utf-8';
    case '.js': return 'application/javascript; charset=utf-8';
    case '.json': return 'application/json; charset=utf-8';
    case '.svg': return 'image/svg+xml';
    case '.png': return 'image/png';
    case '.jpg':
    case '.jpeg': return 'image/jpeg';
    case '.ico': return 'image/x-icon';
    default: return 'application/octet-stream';
  }
}

function safeResolve(urlPath) {
  const clean = decodeURIComponent(urlPath || '/').replace(/^\/+/, '');
  const target = path.resolve(ROOT, clean);
  if (!target.startsWith(ROOT)) {
    return null; // prevent path traversal
  }
  return target;
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  let filePath = safeResolve(url.pathname);

  // Serve index when root or when requested file not provided
  if (!filePath || url.pathname === '/' || !path.extname(filePath)) {
    filePath = INDEX;
  }

  fs.stat(filePath, (err, stat) => {
    if (err || !stat.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('404 Not Found');
      return;
    }
    const stream = fs.createReadStream(filePath);
    res.writeHead(200, { 'Content-Type': getContentType(filePath) });
    stream.pipe(res);
  });
});

server.listen(PORT, () => {
  console.log(`Static preview server running at http://localhost:${PORT}/`);
});