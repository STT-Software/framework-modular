import { spawn } from 'node:child_process';
import { createServer, request } from 'node:http';
import { createInterface } from 'node:readline';

// Keep the dashboard, API and all other paths off the public tunnel.
const path = '/webhooks/whatsapp';
const server = createServer({ requestTimeout: 20_000 }, (req, res) => {
  if (req.url.split('?')[0] !== path || !['GET', 'POST'].includes(req.method)) {
    res.writeHead(404).end();
    return;
  }
  const headers = {};
  for (const name of ['content-type', 'content-encoding', 'x-hub-signature-256']) {
    if (req.headers[name]) headers[name] = req.headers[name];
  }
  const upstream = request({
    host: '127.0.0.1', port: 8080, method: req.method, path: req.url, headers, timeout: 15_000,
  }, response => {
    res.writeHead(response.statusCode, { 'Content-Type': 'text/plain', 'Cache-Control': 'no-store' });
    if (response.statusCode === 200 && req.method === 'GET') response.pipe(res);
    else { response.resume(); res.end(); }
  });
  upstream.on('error', () => { if (!res.headersSent) res.writeHead(503); res.end(); });
  upstream.on('timeout', () => upstream.destroy());
  req.on('aborted', () => upstream.destroy());
  req.pipe(upstream);
});

server.listen(0, '127.0.0.1', () => {
  const tunnel = spawn('cloudflared', [
    'tunnel', '--no-autoupdate', '--protocol', 'http2', '--url', 'http://127.0.0.1:' + server.address().port,
  ], { stdio: ['ignore', 'ignore', 'pipe'], env: { PATH: process.env.PATH, HOME: process.env.HOME } });
  // Do not print request URLs, verification tokens or provider diagnostics containing credentials.
  const lines = createInterface({ input: tunnel.stderr });
  lines.on('line', line => {
    const origin = line.match(/https:\/\/(?:[a-z0-9-]+\.)+trycloudflare\.com\b/)?.[0];
    if (origin) console.log('Callback URL', origin + path);
    if (line.includes('Registered tunnel connection')) console.log('Tunnel connected');
  });
  const stop = () => { server.close(); tunnel.kill('SIGTERM'); };
  const timer = setTimeout(stop, 2 * 60 * 60 * 1000);
  process.once('SIGTERM', stop);
  process.once('SIGINT', stop);
  tunnel.on('error', () => console.error('Could not start cloudflared'));
  tunnel.on('close', code => {
    clearTimeout(timer);
    server.close();
    if (code) { console.error('Tunnel closed with an error'); process.exitCode = 1; }
  });
});
