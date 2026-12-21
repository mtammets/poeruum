// Runs the production cloud launcher against the real PlayerApp with fixture
// APIs/audio. No production device, playlist or provisioning key is touched.
/* global document */
import assert from 'node:assert/strict';
import { mkdtemp, rm, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { createServer, request } from 'node:http';
import { expect } from '@playwright/test';
import { playerHostConfig, runPlayerHost } from '../tools/siirus-player/runner.mjs';

let origin = process.env.PLAYWRIGHT_BASE_URL || 'http://127.0.0.1:5181';
// Docker can reach the developer server via host.docker.internal, but browser
// APIs such as crypto.randomUUID require a secure origin. Keep the fixture on
// loopback without weakening the production browser's security settings.
let proxy;
if (process.env.SIIRUS_TEST_UPSTREAM) {
  const upstream = new URL(process.env.SIIRUS_TEST_UPSTREAM);
  proxy = createServer((req, res) => {
    const localOrigin = upstream.hostname === 'host.docker.internal' ? `http://localhost:${upstream.port}` : upstream.origin;
    const forwarding = request(new URL(req.url, upstream), { method: req.method,
      headers: { ...req.headers, host: new URL(localOrigin).host, origin: localOrigin } }, reply => {
      res.writeHead(reply.statusCode, reply.headers); reply.pipe(res);
    });
    forwarding.on('error', () => { res.writeHead(502); res.end(); }); req.pipe(forwarding);
  });
  await new Promise(resolve => proxy.listen(0, '127.0.0.1', resolve));
  origin = `http://127.0.0.1:${proxy.address().port}`;
}
const deviceId = '00000000-0000-4000-8000-000000000099';
const dataDir = await mkdtemp(join(tmpdir(), 'siirus-cloud-test-'));
const config = playerHostConfig({ SIIRUS_PLAYER_URL: origin, SIIRUS_PLAYER_ID: deviceId,
  SIIRUS_PLAYER_PROVISIONING_KEY: 'a'.repeat(43), SIIRUS_PLAYER_DATA_DIR: dataDir });
assert.throws(() => playerHostConfig({ ...process.env, SIIRUS_PLAYER_URL: 'http://example.com' }));
const tone = Buffer.alloc(44 + 24000 * 20 * 2);
tone.write('RIFF'); tone.writeUInt32LE(tone.length - 8, 4); tone.write('WAVEfmt ', 8);
tone.writeUInt32LE(16, 16); tone.writeUInt16LE(1, 20); tone.writeUInt16LE(1, 22);
tone.writeUInt32LE(24000, 24); tone.writeUInt32LE(48000, 28); tone.writeUInt16LE(2, 32); tone.writeUInt16LE(16, 34);
tone.write('data', 36); tone.writeUInt32LE(tone.length - 44, 40);
for (let n = 0; n < 24000 * 20; n++) tone.writeInt16LE(Math.round(Math.sin(2 * Math.PI * 440 * n / 24000) * 2000), 44 + n * 2);
const audio = process.env.SIIRUS_TEST_AUDIO_FILE ? await readFile(process.env.SIIRUS_TEST_AUDIO_FILE) : tone;
const audioType = process.env.SIIRUS_TEST_AUDIO_FILE ? 'audio/mp4' : 'audio/wav';
let snapshot, command = null, provisionCount = 0, page, configDelivered = false, sessionReplaced = false;
const errors = [], logs = [], states = [];
const action = type => { command = { id: randomUUID(), action: typeof type === 'string' ? { type } : type,
  expiresAt: new Date(Date.now() + 60_000).toISOString() }; };
let shutdown, running;
async function start() {
  shutdown = new AbortController(); configDelivered = false;
  running = runPlayerHost(config, { signal: shutdown.signal, log: text => logs.push(text), prepareContext: async context => {
    context.request.post = async (url, options) => {
      assert.equal(url, `${origin}/api/player/provisioning/ticket`);
      assert.equal(options.data.deviceId, deviceId);
      assert.equal(options.data.provisioningKey, config.provisioningKey);
      provisionCount++;
      return { ok: () => true, json: async () => ({ ticket: 'b'.repeat(43) }) };
    };
    page = context.pages()[0];
    page.on('pageerror', error => errors.push(error.message));
    await context.route('**/__cloud-tone-*', route => route.fulfill({ contentType: audioType, body: audio }));
    await context.route('**/api/player/**', async route => {
      const path = new URL(route.request().url()).pathname;
      if (path.endsWith('/provisioning/redeem')) {
        await context.addCookies([{ name: 'fixture-session', value: 'ready', url: origin, expires: Date.now() / 1000 + 3600 }]);
        return route.fulfill({ json: { playerUrl: `/player/${deviceId}` } });
      }
      if (path.endsWith('/session')) return route.fulfill({ status: (await context.cookies()).some(c => c.name === 'fixture-session') ? 204 : 401 });
      if (path.endsWith('/config')) {
        const saved = snapshot;
        await new Promise(resolve => setTimeout(resolve, 500));
        configDelivered = true;
        return route.fulfill({ json: { deviceId, venueId: deviceId, playlistId: deviceId,
          deviceName: 'Cloud fixture', playlistName: 'Same Siirus Player', timezone: 'UTC', settings: {}, announcements: [],
          playbackOptions: { shuffle: false, repeat: true, crossfadeSeconds: 0 },
          ...(saved ? { localPlaybackState: { playlistId: saved.playlistId, trackId: saved.track?.id ?? null,
            volume: saved.volume, paused: saved.status === 'paused' } } : {}),
          playlist: { tracks: ['one', 'two'].map(name => ({ id: `siirus:${name}`, providerId: 'siirus', providerTrackId: name,
            title: name, creator: 'Fixture', duration: 20, audioUrls: [`/__cloud-tone-${name}.wav`] })) },
        } });
      }
      if (path.endsWith('/live')) {
        if (sessionReplaced) return route.fulfill({ status: 401 });
        assert.ok(configDelivered, 'Startup must not overwrite the saved state before reading it');
        const body = route.request().postDataJSON(); snapshot = body.snapshot; states.push(snapshot.status);
        if (body.acknowledgedId === command?.id) command = null;
        return route.fulfill({ json: { playlistId: deviceId, command } });
      }
      return route.fulfill({ status: 204 });
    });
  } });
}
const check = (read, expected) => expect.poll(read, { timeout: 120_000 }).toEqual(expected);
try {
  await start();
  await check(() => snapshot?.status, 'playing');
  assert.equal(provisionCount, 1);
  const first = snapshot.track.id;
  action('next');
  await check(() => snapshot?.track?.id !== first && snapshot?.status === 'playing', true);
  // Natural track end advances using the existing Player engine.
  const second = snapshot.track.id;
  await page.evaluate(() => { const audio = [...document.querySelectorAll('audio')].find(a => !a.paused); audio.currentTime = audio.duration - .2; });
  await check(() => snapshot?.track?.id !== second && snapshot?.status === 'playing', true);
  action({ type: 'volume', value: .31 });
  await check(() => Math.round((snapshot?.volume ?? 0) * 100), 31);
  action('pause'); await check(() => snapshot?.status, 'paused');
  const pausedTrack = snapshot.track.id;
  shutdown.abort(); await running;
  const restartStates = states.length;
  await start();
  await check(() => states.length > restartStates, true);
  await new Promise(resolve => setTimeout(resolve, 4000));
  assert.equal(provisionCount, 1, 'Persistent session must not reprovision on restart');
  assert.equal(snapshot.status, 'paused'); assert.equal(snapshot.track.id, pausedTrack);
  assert.equal(Math.round(snapshot.volume * 100), 31);
  assert.ok(states.slice(restartStates).every(state => state === 'paused'), 'No audible startup before restoring pause');
  action('play'); await check(() => snapshot?.status, 'playing');
  sessionReplaced = true;
  await Promise.race([running, new Promise((_, reject) => setTimeout(() => reject(Error('Old host did not yield its session')), 10_000))]);
  assert.equal(provisionCount, 1, 'An old deployment must never re-register over the new Player');
  assert.equal(errors.length, 0, errors.join('\n'));
  assert.ok(!logs.some(text => text.includes('restarting')), logs.join('\n'));
  console.log('PASS cloud Player: provisioning, next, natural advance, volume, pause, persistent restart, resume, deployment handover');
} catch (error) {
  console.error({ snapshot, logs, errors, page: page?.url(), player: await page?.evaluate(() => ({
    text: document.body.innerText.slice(0, 1000), audio: [...document.querySelectorAll('audio')].map(a => ({
      src: a.getAttribute('src'), paused: a.paused, ready: a.readyState, time: a.currentTime, error: a.error?.code,
    })),
  })).catch(() => null) });
  throw error;
} finally {
  shutdown?.abort(); await running;
  await rm(dataDir, { recursive: true, force: true });
  proxy?.closeAllConnections();
  await new Promise(resolve => proxy ? proxy.close(resolve) : resolve());
}
