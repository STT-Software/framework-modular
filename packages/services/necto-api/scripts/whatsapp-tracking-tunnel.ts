import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { isWhatsAppTestEnvironment } from '../src/platform/config/env.validation';

const page = '/turnos/seguimiento';
const lookup = '/api/turnos/tracking';
const html = `<!doctype html><html lang="es"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Necto · Mi turno</title><link rel="stylesheet" href="${page}.css">
</head><body><div id="root"></div><script type="module" src="${page}.js"></script></body></html>`;

interface Assets { js: string; css: string }

// Build the real public page in memory, without the application router, public directory or development server.
export async function buildTrackingPage(): Promise<Assets> {
  const root = resolve(__dirname, '../../../apps/web/modules/app');
  const web = createRequire(resolve(root, 'package.json'));
  const { build, normalizePath } = web('vite');
  const entry = normalizePath(resolve(root, 'src/modules/turnos/tracking-preview.jsx'));
  const styles = normalizePath(resolve(root, 'src/index.css'));
  const client = normalizePath(resolve(root, 'src/modules/turnos/api/publicTrackingApi.ts'));
  const result = await build({
    root, configFile: false, envFile: false, publicDir: false, logLevel: 'silent',
    resolve: { alias: { '@': resolve(root, 'src') } },
    define: { 'process.env.NODE_ENV': '"production"' },
    esbuild: { jsx: 'automatic' },
    plugins: [{
      name: 'private-tracking-preview',
      resolveId(id: string) { if (id === entry) return id; },
      load(id: string) {
        if (id === styles) return `
          @import "tailwindcss" source(none);
          @import "./css/theme.css";
          @source "./elements/ui/button";`;
        if (id === entry) return `
          import { createRoot } from 'react-dom/client';
          import { BrowserRouter } from 'react-router';
          import { AppMetaProvider } from '@/shell/meta';
          import '@fontsource/dm-sans/latin-400.css';
          import '@fontsource/dm-sans/latin-500.css';
          import '@fontsource/dm-sans/latin-600.css';
          import '@fontsource/dm-sans/latin-700.css';
          import '@/index.css';
          import PublicTrackingPage from './pages/PublicTrackingPage';
          createRoot(document.getElementById('root')).render(
            <AppMetaProvider><BrowserRouter><PublicTrackingPage /></BrowserRouter></AppMetaProvider>
          );`;
        // Keep the private token out of all URLs visible to the tunnel and its access logs.
        if (id === client) return `
          export async function readTracking(token, signal) {
            if (!/^[\\w-]{43}$/.test(token)) return null;
            const result = await fetch('${lookup}', {
              signal, credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer', redirect: 'error',
              headers: { Authorization: 'Bearer ' + token },
            });
            if (result.status === 404) return null;
            if (!result.ok) throw new Error('Tracking unavailable');
            return result.json();
          }`;
      },
    }],
    build: {
      write: false, sourcemap: false, copyPublicDir: false,
      lib: { entry, formats: ['es'], fileName: 'tracking', cssFileName: 'tracking' },
    },
  });
  const output = Array.isArray(result) ? result[0].output : result.output;
  const js = output.find((file: { fileName: string }) => file.fileName === 'tracking.js')?.code;
  const css = output.find((file: { fileName: string }) => file.fileName === 'tracking.css')?.source;
  if (output.length !== 2 || typeof js !== 'string' || typeof css !== 'string' || !js.includes(lookup)) {
    throw new Error('Unexpected tracking assets');
  }
  return { js, css };
}

export function createTrackingServer(assets: Assets, get = fetch) {
  return createServer({ requestTimeout: 15_000 }, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');
    res.setHeader('Content-Security-Policy', "default-src 'none'; script-src 'self'; style-src 'self'; font-src data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
    if (req.method !== 'GET') return res.writeHead(404).end();
    if (req.url === page) return res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(html);
    if (req.url === page + '.js') return res.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8' }).end(assets.js);
    if (req.url === page + '.css') return res.writeHead(200, { 'Content-Type': 'text/css; charset=utf-8' }).end(assets.css);
    const token = req.headers.authorization?.match(/^Bearer ([\w-]{43})$/)?.[1];
    if (req.url !== lookup || !token) return res.writeHead(404).end();

    try {
      // Never forward cookies, browser credentials, caller-selected paths or headers from the local API.
      const api = await get('http://127.0.0.1:8080/turnos/tracking/' + token, {
        signal: AbortSignal.timeout(10_000), redirect: 'error',
      });
      if (api.status !== 200 || !api.headers.get('content-type')?.startsWith('application/json')) {
        await api.body?.cancel();
        return res.writeHead(api.status === 404 ? 404 : 503).end();
      }
      const body = await api.json();
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' }).end(JSON.stringify(body));
    } catch { res.writeHead(503).end(); }
  });
}

async function main() {
  if (!isWhatsAppTestEnvironment(process.env.NODE_ENV) || process.argv.length !== 2) {
    console.error('Run without arguments in a local development or test environment.');
    process.exitCode = 1;
    return;
  }
  const server = createTrackingServer(await buildTrackingPage());
  server.listen(0, '127.0.0.1', () => {
    const addr = server.address();
    if (!addr || typeof addr === 'string') throw new Error('Missing tracking address');
    const tunnel = spawn('cloudflared', [
      'tunnel', '--no-autoupdate', '--protocol', 'http2', '--url', 'http://127.0.0.1:' + addr.port,
    ], { stdio: ['ignore', 'ignore', 'pipe'], env: { PATH: process.env.PATH, HOME: process.env.HOME } });
    createInterface({ input: tunnel.stderr }).on('line', line => {
      const origin = line.match(/https:\/\/(?:[a-z0-9-]+\.)+trycloudflare\.com\b/)?.[0];
      if (origin) console.log('Tracking origin', origin);
      if (line.includes('Registered tunnel connection')) console.log('Tracking tunnel connected');
    });
    const stop = () => { server.close(); tunnel.kill('SIGTERM'); };
    const timer = setTimeout(stop, 2 * 60 * 60 * 1000);
    process.once('SIGINT', stop);
    process.once('SIGTERM', stop);
    tunnel.on('error', () => console.error('Could not start cloudflared'));
    tunnel.on('close', code => {
      clearTimeout(timer);
      server.close();
      if (code) { console.error('Tracking tunnel closed with an error'); process.exitCode = 1; }
    });
  });
}

if (require.main === module) void main().catch(() => {
  console.error('Could not build the public tracking page. Check the web dependencies.');
  process.exitCode = 1;
});
