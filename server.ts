import express from 'express';
import type { Request, Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import type { ReadableStream as NodeWebReadableStream } from 'node:stream/web';

const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';
const IS_PROD = process.env.NODE_ENV === 'production';

// Strictly pinned upstream target and brand constants.
const UPSTREAM_ORIGIN = 'https://sachinacademy.studybeepro.site';
const UPSTREAM_HOST = new URL(UPSTREAM_ORIGIN).host;
const BRAND_NAME = 'GB STUDY';
const BRAND_ICON_URL =
  'https://www.gbstudys.cc.cd/assets/aistudio/gb-study-icon_5c58945d.png';
const OLD_ICON_URL =
  'https://i.ibb.co/yF4mhNPB/f493d534-fbf8-4b31-b741-83b343f8a9e1.jpg';

const PROXY_API_PATHS = new Set([
  '/batches.php',
  '/api.php',
  '/auth.php',
  '/play.php',
  '/hls.php',
  '/mpd.php',
  '/pdf.php',
]);

const PROXY_HTML_PATHS = new Set(['/player.html']);

const HOP_BY_HOP_REQUEST_HEADERS = new Set([
  'host',
  'connection',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization',
  'proxy-connection',
  'te',
  'trailer',
  'transfer-encoding',
  'upgrade',
  'content-length',
  'accept-encoding',
  'cf-connecting-ip',
  'cf-ipcountry',
  'cf-ray',
  'cf-visitor',
  'x-forwarded-for',
  'x-forwarded-host',
  'x-forwarded-proto',
  'x-forwarded-port',
  'x-real-ip',
]);

const STRIPPED_RESPONSE_HEADERS = new Set([
  'connection',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization',
  'te',
  'trailer',
  'transfer-encoding',
  'upgrade',
  'content-security-policy',
  'content-security-policy-report-only',
  'x-frame-options',
  'strict-transport-security',
  'alt-svc',
  'report-to',
  'nel',
]);

const FAVICON_PATHS = new Set([
  '/favicon.ico',
  '/favicon.png',
  '/apple-touch-icon.png',
  '/apple-touch-icon-precomposed.png',
]);

// Visual-only CSS upgrade injected into the battle-tested upstream player.html
// so video/DRM/CK/PDF playback logic remains 100% untouched.
const PLAYER_STUDIO_CSS = `
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
<link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap" rel="stylesheet" />
<style id="gb-study-player-skin">
  :root {
    --accent-purple: #5a4bda !important;
  }
  html, body {
    background-color: hsl(213 31% 7%) !important;
    color: hsl(210 40% 98%) !important;
    font-family: 'Plus Jakarta Sans', system-ui, -apple-system, sans-serif !important;
  }
  header {
    background: hsla(213, 31%, 7%, 0.85) !important;
    backdrop-filter: blur(12px) !important;
    border-color: hsl(210 13% 27%) !important;
    box-shadow: 0 1px 8px #00000014 !important;
  }
  button {
    transition: background-color 150ms ease, color 150ms ease, transform 150ms ease !important;
  }
  .nt-player-menu {
    animation: 0.18s ease-out both nt-player-menu-in;
  }
  @keyframes nt-player-menu-in {
    from { opacity: 0; transform: translateY(8px) scale(0.98); }
    to { opacity: 1; transform: translateY(0) scale(1); }
  }
</style>
`;

let cachedIcon: { buffer: Buffer; contentType: string } | null = null;

async function getBrandIcon(): Promise<{ buffer: Buffer; contentType: string } | null> {
  if (cachedIcon) return cachedIcon;
  try {
    const iconRes = await fetch(BRAND_ICON_URL, {
      redirect: 'follow',
      signal: AbortSignal.timeout(10_000),
    });
    if (!iconRes.ok) return null;
    const contentType = iconRes.headers.get('content-type') || 'image/png';
    if (!contentType.toLowerCase().startsWith('image/')) return null;
    const buffer = Buffer.from(await iconRes.arrayBuffer());
    cachedIcon = { buffer, contentType };
    return cachedIcon;
  } catch {
    return null;
  }
}

function getProxyOrigin(req: Request): string {
  const protoHeader = req.headers['x-forwarded-proto'];
  const proto =
    typeof protoHeader === 'string' && protoHeader.length > 0
      ? protoHeader.split(',')[0].trim()
      : req.protocol || 'http';
  const hostHeader = req.headers['x-forwarded-host'] || req.headers.host;
  const host =
    typeof hostHeader === 'string' && hostHeader.length > 0
      ? hostHeader.split(',')[0].trim()
      : `localhost:${PORT}`;
  const safeProto = proto === 'https' ? 'https' : 'http';
  return `${safeProto}://${host}`;
}

function buildUpstreamUrl(rawUrl: string): URL | null {
  if (!rawUrl || !rawUrl.startsWith('/') || rawUrl.startsWith('//')) {
    return null;
  }
  if (rawUrl.includes('\\')) {
    return null;
  }
  try {
    const parsed = new URL(rawUrl, UPSTREAM_ORIGIN);
    if (parsed.protocol !== 'https:' || parsed.origin !== UPSTREAM_ORIGIN) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function rewritePlayerHtml(html: string): string {
  let out = html;
  out = out.replace(/Study<span>Bee<\/span>/g, 'GB <span>STUDY</span>');
  out = out.replace(/StudyBee/g, BRAND_NAME);
  out = out.split(OLD_ICON_URL).join(BRAND_ICON_URL);
  out = out.replace(/https?:\/\/sachinacademy\.studybeepro\.site/gi, '');

  const iconTags = [
    `<link rel="icon" type="image/png" href="${BRAND_ICON_URL}" />`,
    `<link rel="apple-touch-icon" href="${BRAND_ICON_URL}" />`,
  ].join('');
  if (/<head(?:\s[^>]*)?>/i.test(out)) {
    out = out.replace(/<head(?:\s[^>]*)?>/i, (m) => `${m}${iconTags}`);
  }
  if (/<\/head>/i.test(out)) {
    out = out.replace(/<\/head>/i, `${PLAYER_STUDIO_CSS}</head>`);
  }
  return out;
}

function rewriteOriginReferences(text: string, proxyOrigin: string): string {
  const escapedProxyOrigin = proxyOrigin.replace(/\//g, '\\/');
  return text
    .replace(/https?:\/\/sachinacademy\.studybeepro\.site/gi, proxyOrigin)
    .replace(/https?:\\\/\\\/sachinacademy\.studybeepro\.site/gi, escapedProxyOrigin);
}

function rewriteLocationHeader(location: string): string {
  try {
    const resolved = new URL(location, UPSTREAM_ORIGIN);
    if (resolved.origin === UPSTREAM_ORIGIN) {
      return `${resolved.pathname}${resolved.search}${resolved.hash}`;
    }
    return location;
  } catch {
    return location;
  }
}

function rewriteSetCookie(cookie: string): string {
  return cookie.replace(/;\s*domain=[^;]*/gi, '');
}

function shouldRewriteText(contentType: string, pathname: string): 'html' | 'text' | 'none' {
  const ct = contentType.toLowerCase();
  const lowerPath = pathname.toLowerCase();
  if (ct.includes('text/html') || ct.includes('application/xhtml+xml')) return 'html';
  if (
    ct.includes('application/json') ||
    ct.includes('mpegurl') ||
    ct.includes('dash+xml') ||
    ct.includes('application/xml') ||
    ct.includes('text/xml') ||
    lowerPath.endsWith('.m3u8') ||
    lowerPath.endsWith('.mpd')
  ) {
    return 'text';
  }
  return 'none';
}

async function handleProxyRequest(req: Request, res: Response): Promise<void> {
  const targetUrl = buildUpstreamUrl(req.originalUrl);
  if (!targetUrl) {
    res.status(400).json({ error: 'Invalid request path.' });
    return;
  }

  const upstreamHeaders = new Headers();
  for (const [key, value] of Object.entries(req.headers)) {
    const lower = key.toLowerCase();
    if (HOP_BY_HOP_REQUEST_HEADERS.has(lower) || value === undefined) continue;
    if (lower === 'origin') {
      upstreamHeaders.set('origin', UPSTREAM_ORIGIN);
      continue;
    }
    if (lower === 'referer') {
      try {
        const refUrl = new URL(Array.isArray(value) ? value[0] : value);
        upstreamHeaders.set(
          'referer',
          `${UPSTREAM_ORIGIN}${refUrl.pathname}${refUrl.search}`
        );
      } catch {
        upstreamHeaders.set('referer', `${UPSTREAM_ORIGIN}/`);
      }
      continue;
    }
    if (Array.isArray(value)) {
      for (const item of value) upstreamHeaders.append(key, item);
    } else {
      upstreamHeaders.set(key, value);
    }
  }

  upstreamHeaders.set('host', UPSTREAM_HOST);
  upstreamHeaders.set('accept-encoding', 'identity');
  if (!upstreamHeaders.has('user-agent')) {
    upstreamHeaders.set(
      'user-agent',
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
    );
  }

  const method = req.method.toUpperCase();
  const hasBody =
    method !== 'GET' &&
    method !== 'HEAD' &&
    method !== 'OPTIONS' &&
    Buffer.isBuffer(req.body) &&
    req.body.length > 0;

  const abortController = new AbortController();
  const onClientClose = () => {
    if (!res.writableEnded) abortController.abort();
  };
  res.on('close', onClientClose);

  try {
    const upstreamRes = await fetch(targetUrl, {
      method,
      headers: upstreamHeaders,
      body: hasBody ? new Uint8Array(req.body) : undefined,
      redirect: 'manual',
      signal: abortController.signal,
    });

    const contentType = upstreamRes.headers.get('content-type') || '';
    const rewriteMode =
      method === 'HEAD' ? 'none' : shouldRewriteText(contentType, targetUrl.pathname);

    upstreamRes.headers.forEach((value, key) => {
      const lower = key.toLowerCase();
      if (STRIPPED_RESPONSE_HEADERS.has(lower) || lower === 'set-cookie') return;
      if (
        rewriteMode !== 'none' &&
        (lower === 'content-length' || lower === 'content-encoding')
      ) {
        return;
      }
      if (lower === 'content-encoding') return;
      if (lower === 'location') {
        res.setHeader('Location', rewriteLocationHeader(value));
        return;
      }
      res.setHeader(key, value);
    });

    const setCookies =
      typeof upstreamRes.headers.getSetCookie === 'function'
        ? upstreamRes.headers.getSetCookie()
        : [];
    if (setCookies.length > 0) {
      res.setHeader('Set-Cookie', setCookies.map(rewriteSetCookie));
    }

    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.status(upstreamRes.status);

    if (method === 'HEAD' || !upstreamRes.body) {
      res.end();
      return;
    }

    if (rewriteMode === 'html') {
      const html = await upstreamRes.text();
      const rewritten = rewritePlayerHtml(html);
      res.setHeader('Content-Length', Buffer.byteLength(rewritten, 'utf8'));
      res.send(rewritten);
      return;
    }

    if (rewriteMode === 'text') {
      const text = await upstreamRes.text();
      const rewritten = rewriteOriginReferences(text, getProxyOrigin(req));
      res.setHeader('Content-Length', Buffer.byteLength(rewritten, 'utf8'));
      res.send(rewritten);
      return;
    }

    const nodeStream = Readable.fromWeb(
      upstreamRes.body as unknown as NodeWebReadableStream
    );
    nodeStream.on('error', () => {
      if (!res.headersSent) res.status(502).end();
      else res.destroy();
    });
    nodeStream.pipe(res);
  } catch {
    if (abortController.signal.aborted || res.headersSent) {
      res.end();
      return;
    }
    res.status(502).json({ error: 'Upstream service temporarily unavailable.' });
  } finally {
    res.off('close', onClientClose);
  }
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', true);

  // Serve the GB STUDY icon directly for browser favicon requests.
  app.use(async (req: Request, res: Response, next) => {
    if ((req.method === 'GET' || req.method === 'HEAD') && FAVICON_PATHS.has(req.path)) {
      const icon = await getBrandIcon();
      if (icon) {
        res.setHeader('Content-Type', icon.contentType);
        res.setHeader('Cache-Control', 'public, max-age=86400');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        if (req.method === 'HEAD') {
          res.status(200).end();
          return;
        }
        res.status(200).send(icon.buffer);
        return;
      }
      res.redirect(302, BRAND_ICON_URL);
      return;
    }
    next();
  });

  // Parse raw body only for proxied PHP endpoints & player route.
  const rawBodyParser = express.raw({ type: () => true, limit: '10mb' });
  app.use((req: Request, res: Response, next) => {
    if (PROXY_API_PATHS.has(req.path) || PROXY_HTML_PATHS.has(req.path)) {
      rawBodyParser(req, res, () => {
        void handleProxyRequest(req, res);
      });
      return;
    }
    next();
  });

  // Serve the redesigned GB STUDY React SPA via Vite (dev) or dist/ (production).
  const distDir = path.resolve(process.cwd(), 'dist');
  if (!IS_PROD && !fs.existsSync(path.join(distDir, '.production-lock'))) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'custom',
    });

    app.use(vite.middlewares);

    app.use('*', async (req: Request, res: Response, next) => {
      try {
        const templatePath = path.resolve(process.cwd(), 'index.html');
        const template = fs.readFileSync(templatePath, 'utf-8');
        const transformed = await vite.transformIndexHtml(req.originalUrl, template);
        res.status(200).set({ 'Content-Type': 'text/html; charset=utf-8' }).end(transformed);
      } catch (err) {
        next(err);
      }
    });
  } else {
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, HOST, () => {
    console.log(`${BRAND_NAME} studio server listening on http://${HOST}:${PORT}`);
  });
}

void startServer();
