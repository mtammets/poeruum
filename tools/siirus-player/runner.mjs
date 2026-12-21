// Hosts the existing /player page. All music, scheduling and Studio commands
// remain in PlayerApp; this process only starts and supervises its browser.
/* global AbortController */
import process from 'node:process';
import console from 'node:console';
import { chromium } from 'playwright-core';
import { mkdir } from 'node:fs/promises';
import { isAbsolute, resolve, join } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL, fileURLToPath, URL, URLSearchParams } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';

export function playerHostConfig(env) {
  const server = new URL(env.SIIRUS_PLAYER_URL || 'https://siirus.ee');
  if ((server.protocol !== 'https:' && !(server.protocol === 'http:' && ['localhost', '127.0.0.1', 'host.docker.internal'].includes(server.hostname)))
    || server.username || server.password || server.pathname !== '/' || server.search || server.hash) throw Error('Invalid player origin');
  const deviceId = env.SIIRUS_PLAYER_ID || '';
  const provisioningKey = env.SIIRUS_PLAYER_PROVISIONING_KEY || '';
  const dataDir = env.SIIRUS_PLAYER_DATA_DIR || join(tmpdir(), 'poeruum-siirus-player');
  if (!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(deviceId)
    || !/^[A-Za-z0-9_-]{43}$/.test(provisioningKey) || !isAbsolute(dataDir)) throw Error('Invalid player configuration');
  return { origin: server.origin, deviceId, provisioningKey, dataDir };
}

export async function provisionPlayer(context, config) {
  const response = await context.request.post(`${config.origin}/api/player/provisioning/ticket`, {
    data: { deviceId: config.deviceId, provisioningKey: config.provisioningKey }, timeout: 15_000,
  });
  if (!response.ok()) throw Error('Player provisioning unavailable');
  const { ticket } = await response.json();
  if (!/^[A-Za-z0-9_-]{43}$/.test(ticket || '')) throw Error('Invalid provisioning response');
  // The existing setup page redeems the one-use ticket and clears the fragment.
  return `${config.origin}/player/setup#${new URLSearchParams({ deviceId: config.deviceId, ticket })}`;
}

export async function runPlayerHost(config, { signal, log = console.log, prepareContext } = {}) {
  await mkdir(config.dataDir, { recursive: true, mode: 0o700 });
  let launch = {};
  if (process.platform === 'linux') {
    const { default: binary, inflate } = await import('@sparticuz/chromium');
    binary.setGraphicsMode = false;
    // Use the package's bundled libraries on native Render as well as Lambda;
    // no apt installation or extra container/service is required.
    await inflate(fileURLToPath(new URL('../bin/al2023.tar.br', import.meta.resolve('@sparticuz/chromium'))));
    launch = { executablePath: await binary.executablePath(),
      env: { ...process.env, FONTCONFIG_PATH: join(tmpdir(), 'fonts'),
        LD_LIBRARY_PATH: [join(tmpdir(), 'al2023/lib'), process.env.LD_LIBRARY_PATH].filter(Boolean).join(':') },
      args: binary.args.filter(arg => !['--disable-web-security', '--allow-running-insecure-content', '--disable-site-isolation-trials'].includes(arg))
        .map(arg => arg.startsWith('--disable-features=') ? '--disable-features=AudioServiceOutOfProcess' : arg)
        .concat('--single-process'),
    };
  }
  let backoff = 5_000, ownedSession = false, superseded = false;
  while (!signal?.aborted) {
    let context;
    try {
      context = await chromium.launchPersistentContext(config.dataDir, {
        ...launch,
        headless: true, reducedMotion: 'reduce', viewport: { width: 800, height: 600 },
        args: [...(launch.args || []), '--autoplay-policy=no-user-gesture-required', '--disable-background-timer-throttling',
          '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', '--disk-cache-size=67108864'],
      });
      const close = () => { void context.close().catch(() => {}); };
      signal?.addEventListener('abort', close, { once: true });
      try {
        await prepareContext?.(context);
        const page = context.pages()[0] || await context.newPage();
        for (const extra of context.pages().slice(1)) await extra.close();
        let lastHeartbeat = Date.now(), connected = false, activationNeeded = false;
        const livePath = `/api/player/${config.deviceId}/live`;
        page.on('response', response => {
          const url = new URL(response.url());
          if (url.origin !== config.origin) return;
          if (url.pathname === livePath && response.ok()) {
            lastHeartbeat = Date.now(); backoff = 5_000; ownedSession = true;
            if (!connected) { connected = true; log('Siirus Player connected'); }
          }
          if (url.pathname === `/api/player/${config.deviceId}/session` && response.ok()) ownedSession = true;
          if (url.pathname.startsWith(`/api/player/${config.deviceId}/`) && [401, 403].includes(response.status())) {
            // Provisioning atomically replaces the old browser's credentials.
            // A rolling deploy hands control to the new instance; the old host
            // must close, never fight it by registering the same Player again.
            if (ownedSession) { superseded = true; close(); }
            else activationNeeded = true;
          }
        });
        await page.goto(`${config.origin}/player/${config.deviceId}`, { waitUntil: 'domcontentloaded', timeout: 60_000 });
        // Reuse the saved session whenever valid; provisioning rotates it only
        // when activation is needed, never at every browser restart.
        let provisioned = false;
        while (!signal?.aborted && !page.isClosed()) {
          await delay(5000, undefined, { signal });
          if (activationNeeded && !provisioned) {
            provisioned = true; activationNeeded = false;
            await page.goto(await provisionPlayer(context, config), { waitUntil: 'domcontentloaded', timeout: 60_000 });
            lastHeartbeat = Date.now();
          }
          // A paused or scheduled Player still reports heartbeats. Never issue
          // Play/Next, simulate clicks, or recover merely because audio is quiet.
          if (Date.now() - lastHeartbeat > 120_000) throw Error('Player heartbeat expired');
        }
      } finally { signal?.removeEventListener('abort', close); }
    } catch {
      // Browser errors may include tickets, cookies or signed audio URLs.
      if (!signal?.aborted && !superseded) log('Siirus Player disconnected; restarting browser');
    } finally { await context?.close().catch(() => {}); }
    if (superseded) { log('Siirus Player session replaced; this host has stopped'); return; }
    if (!signal?.aborted) {
      await delay(backoff, undefined, { signal }).catch(() => {});
      backoff = Math.min(60_000, backoff * 2);
    }
  }
}

/** Optional on the existing Poeruum service; no additional service or listener. */
export function configuredSiirusPlayer(env = process.env) {
  if (!env.SIIRUS_PLAYER_ID || !env.SIIRUS_PLAYER_PROVISIONING_KEY) return { close: async () => {} };
  const shutdown = new AbortController();
  const run = Promise.resolve().then(() => runPlayerHost(playerHostConfig(env), { signal: shutdown.signal }))
    .catch(() => console.error('Siirus Player host could not start'));
  return { close: async () => { shutdown.abort(); await run; } };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const shutdown = new AbortController();
  for (const event of ['SIGINT', 'SIGTERM']) process.once(event, () => shutdown.abort());
  try { await runPlayerHost(playerHostConfig(process.env), { signal: shutdown.signal }); }
  catch { console.error('Siirus Player host could not start'); process.exitCode = 1; }
}
