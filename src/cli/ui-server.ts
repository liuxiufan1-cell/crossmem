#!/usr/bin/env node
import { spawn } from 'node:child_process';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { realpathSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { development } from '../config/loader.js';
import { loadUiHtml } from '../mcp/tools/ui-tools.js';
import { handleUiAction, type UiActionName } from '../ui/service.js';

export interface UiServerOptions {
  port?: number;
  host?: string;
  configPath?: string;
  homeDir?: string;
  repoDir?: string;
  openBrowser?: boolean;
}

export interface RunningUiServer {
  url: string;
  port: number;
  csrfToken: string;
  close: () => Promise<void>;
}

const VALID_ACTIONS = new Set<UiActionName>([
  'taskLookup', 'dashboard', 'outcomeText', 'cardPage', 'cardEvents', 'identity', 'lessonPage', 'lessonReview', 'lessonCapture', 'lessonRetry', 'taskCreate', 'taskEdit', 'saveOutcome', 'modelStatus', 'modelInstall', 'modelPause', 'modelRemove', 'getState',
  'saveConfig',
  'saveSecret',
  'rebuildIndex',
  'testCloud',
  'testArchive',
  'applyClients',
  'runDoctor',
  'checkUpdate',
  'applyUpdate',
]);

function readJsonBody(req: IncomingMessage, maxBytes = 512 * 1024): Promise<Record<string, unknown>> {
  return new Promise((resolvePromise, rejectPromise) => {
    const chunks: Buffer[] = [];
    let total = 0;
    req.on('data', (chunk: Buffer) => {
      total += chunk.length;
      if (total > maxBytes) {
        req.destroy();
        rejectPromise(new Error('Request body too large'));
        return;
      }
      chunks.push(chunk);
    });
    req.on('error', (err) => rejectPromise(err));
    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf8').trim();
        resolvePromise(raw ? (JSON.parse(raw) as Record<string, unknown>) : {});
      } catch {
        rejectPromise(new Error('Invalid JSON body'));
      }
    });
  });
}

function sendJson(res: ServerResponse, statusCode: number, body: unknown): void {
  const payload = JSON.stringify(body);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(payload);
}

function safeTokenMatch(provided: string, expected: string): boolean {
  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

function launchBrowser(url: string): void {
  try {
    if (process.platform === 'win32') {
      spawn('cmd.exe', ['/c', 'start', '', url], { windowsHide:true, detached: true, stdio: 'ignore' }).unref();
    } else if (process.platform === 'darwin') {
      spawn('open', [url], { detached: true, stdio: 'ignore' }).unref();
    } else {
      spawn('xdg-open', [url], { detached: true, stdio: 'ignore' }).unref();
    }
  } catch {
    // Best-effort browser launch
  }
}

export async function startUiServer(options: UiServerOptions = {}): Promise<RunningUiServer> {
  const host = options.host ?? '127.0.0.1';
  const port = options.port ?? 3789;
  const csrfToken = randomBytes(32).toString('hex');
  const baseHtml = loadUiHtml();
  const injectedHtml = baseHtml.replace(
    '</head>',
    `  <meta name="crossmem-csrf" content="${csrfToken}" />\n</head>`
  );

  const server = createServer(async (req, res) => {
    const reqUrl = new URL(req.url || '/', `http://${host}`);

    if (req.method === 'GET' && reqUrl.pathname === '/') {
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
        'Content-Security-Policy': "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self';",
      });
      res.end(injectedHtml);
      return;
    }

    if (req.method === 'POST' && reqUrl.pathname === '/api/action') {
      const headerToken = String(req.headers['x-crossmem-token'] || '');
      if (!safeTokenMatch(headerToken, csrfToken)) {
        sendJson(res, 403, { ok: false, error: 'Invalid or missing CSRF token' });
        return;
      }
      try {
        const body = await readJsonBody(req);
        const action = String(body.action || '') as UiActionName;
        if (!VALID_ACTIONS.has(action)) {
          sendJson(res, 400, { ok: false, error: `Unsupported action: ${action}` });
          return;
        }
        const payload =
          body.payload && typeof body.payload === 'object' && !Array.isArray(body.payload)
            ? (body.payload as Record<string, unknown>)
            : {};
        const result = await handleUiAction(action, payload, {
          configPath: options.configPath,
          homeDir: options.homeDir,
          repoDir: options.repoDir,
        });
        sendJson(res, 200, result);
      } catch (err) {
        sendJson(res, 400, { ok: false, error: (err as Error).message });
      }
      return;
    }

    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not Found');
  });

  await new Promise<void>((resolvePromise, rejectPromise) => {
    server.once('error', rejectPromise);
    server.listen(port, host, () => resolvePromise());
  });

  const addr = server.address();
  const actualPort = typeof addr === 'object' && addr ? addr.port : port;
  const url = `http://${host}:${actualPort}`;
  if (options.openBrowser) {
    launchBrowser(url);
  }

  return {
    url,
    port: actualPort,
    csrfToken,
    close: () =>
      new Promise<void>((resolvePromise, rejectPromise) => {
        server.close((err) => (err ? rejectPromise(err) : resolvePromise()));
      }),
  };
}

function isMainModule(): boolean {
  if (!process.argv[1]) return false;
  try {
    return (
      pathToFileURL(realpathSync(resolve(process.argv[1]))).href ===
      pathToFileURL(realpathSync(fileURLToPath(import.meta.url))).href
    );
  } catch {
    return pathToFileURL(resolve(process.argv[1])).href === import.meta.url;
  }
}

if (isMainModule()) {
  const argv = process.argv.slice(2);
  let port = development ? 3790 : 3789;
  let openBrowser = true;
  let configPath: string | undefined;

  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--port' && argv[i + 1]) port = Number(argv[++i]) || 3789;
    else if (argv[i] === '--no-open') openBrowser = false;
    else if (argv[i] === '--config' && argv[i + 1]) configPath = argv[++i];
  }

  startUiServer({ port, openBrowser, configPath })
    .then((running) => {
      console.log(`[CrossMem UI] Local Settings Center listening at ${running.url}`);
      console.log('Press Ctrl+C to stop.');
    })
    .catch((err) => {
      console.error(`[CrossMem UI] Failed to start: ${(err as Error).message}`);
      process.exit(1);
    });
}
