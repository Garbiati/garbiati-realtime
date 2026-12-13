import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { setTimeout as sleep } from 'node:timers/promises';

const base = new URL(process.env.APP_ORIGIN ?? 'https://invalid.example');
const isLocal = process.argv.includes('--local') && base.protocol === 'http:' && base.hostname === 'localhost';
assert(base.protocol === 'https:' || isLocal, 'Supply the HTTPS HML origin.');
assert(!base.username && !base.password && base.href === base.origin + '/', 'Supply only the exact origin.');
assert(base.hostname !== 'invalid.example', 'Set APP_ORIGIN.');
const origin = base.origin;
const users = JSON.parse(await readFile(process.env.HOSTED_DEMO_ACCOUNTS_FILE, 'utf8'));
assert.equal(users.length, 3, 'Supply three synthetic HML accounts to check isolation.');
const receiptPath = process.env.HOSTED_SMOKE_RECEIPT_FILE;
const previous = receiptPath && await readFile(receiptPath, 'utf8').then(JSON.parse, error => {
  if (error.code !== 'ENOENT') throw error;
  return null;
});
const sessions = [];
const sockets = [];
let stage = 'readiness';

async function api(path, { method = 'GET', cookie, body } = {}) {
  return fetch(new URL(path, origin), {
    method, redirect: 'error', signal: AbortSignal.timeout(15000),
    headers: { origin, ...(cookie && { cookie }), ...(body && { 'content-type': 'application/json' }) },
    ...(body && { body: JSON.stringify(body) }),
  });
}

async function login({ username, password }) {
  const r = await api('/api/session', { method: 'POST', body: { username, password } });
  assert.equal(r.status, 200);
  const header = r.headers.get('set-cookie') ?? '';
  assert(/;\s*HttpOnly\b/i.test(header), 'Expected an HttpOnly session.');
  if (!isLocal) assert(/;\s*Secure\b/i.test(header), 'Expected a Secure session.');
  const { user } = await r.json();
  const result = { id: user.id, cookie: header.split(';', 1)[0] };
  sessions.push(result);
  return result;
}

function socket(session) {
  const url = new URL('/socket.io/?EIO=4&transport=websocket', origin);
  url.protocol = isLocal ? 'ws:' : 'wss:';
  const ws = new WebSocket(url, { headers: { cookie: session.cookie, origin } });
  sockets.push(ws);
  const frames = [];
  ws.addEventListener('message', e => {
    const frame = String(e.data);
    if (frame.startsWith('0')) ws.send('40');
    else if (frame === '2') ws.send('3');
    else frames.push(frame);
  });
  async function wait(match, duration = 10000) {
    const deadline = Date.now() + duration;
    while (Date.now() < deadline) {
      const found = frames.find(match);
      if (found) return found;
      if (ws.readyState === WebSocket.CLOSED) throw Error('Socket closed before expected frame.');
      await sleep(25);
    }
    throw Error('Expected socket frame not received.');
  }
  async function ack(id, name, body) {
    ws.send('42' + id + JSON.stringify([name, body]));
    const frame = await wait(s => s.startsWith('43' + id + '['));
    return JSON.parse(frame.slice(2 + String(id).length))[0];
  }
  function delivered(id) {
    return wait(s => s.startsWith('42["message:delivered",') && s.includes(id));
  }
  async function received(id) {
    const frame = await wait(s => s.startsWith('42["message:new",') && s.includes(id));
    return JSON.parse(frame.slice(2))[1];
  }
  return {
    ready: () => wait(s => s.startsWith('40{')), wait, ack, delivered, received,
    saw: id => frames.some(f => f.startsWith('42["message:new",') && f.includes(id)),
    close: () => ws.close(),
  };
}

try {
  const health = await api('/api/health');
  assert.equal(health.status, 200);
  assert.equal((await health.json()).ready, true);
  stage = 'synthetic HTTPS login';
  const [a, b, c] = await Promise.all(users.map(login));
  assert.equal(new Set([a.id, b.id, c.id]).size, 3);
  if (!isLocal) {
    const signup = await api('/api/accounts', { method: 'POST', body: {} });
    assert.equal(signup.status, 404);
  }
  stage = 'authorized conversation API and private history';
  const route = await api('/api/conversations/direct', {
    method: 'POST', cookie: a.cookie, body: { recipientId: b.id },
  });
  assert.equal(route.status, 200);
  const { id: conversationId } = await route.json();
  assert.equal(typeof conversationId, 'string');
  const history = '/api/conversations/' + conversationId + '/messages';
  const outsider = await api(history, { cookie: c.cookie });
  assert.equal(outsider.status, 404);
  if (previous) {
    stage = 'history from the previous deployment';
    assert.equal(previous.origin, origin);
    assert.equal(previous.conversationId, conversationId);
    const r = await api(history, { cookie: b.cookie });
    assert.equal(r.status, 200);
    const { messages } = await r.json();
    for (const id of previous.ids) assert.equal(messages.filter(m => m.id === id).length, 1);
  }
  stage = 'two-way live Socket.IO delivery and receipts';
  const [as, bs, cs] = [a, b, c].map(socket);
  await Promise.all([as.ready(), bs.ready(), cs.ready()]);
  // Presence fires only after the server joins each socket to its private room.
  const online = s => s.startsWith('42["presence:snapshot",') &&
    [a.id, b.id, c.id].every(id => JSON.parse(s.slice(2))[1].some(p => p.id === id && p.online));
  await Promise.all([as.wait(online), bs.wait(online), cs.wait(online)]);
  async function send(sender, receiver, seq, text) {
    const saved = await sender.ack(seq, 'message:send', { conversationId, sendId: randomUUID(), text });
    assert.equal(saved.ok, true);
    const id = saved.message.id;
    assert.equal((await receiver.received(id)).text, text);
    assert.equal((await receiver.ack(seq + 1, 'message:received', { messageId: id })).ok, true);
    await sender.delivered(id);
    return id;
  }
  const ids = [
    await send(as, bs, 1, 'HML synthetic smoke A→B ' + randomUUID()),
    await send(bs, as, 3, 'HML synthetic smoke B→A ' + randomUUID()),
  ];
  stage = 'stored history and third-account isolation';
  for (const p of [a, b]) {
    const reply = await api(history, { cookie: p.cookie });
    assert.equal(reply.status, 200);
    const { messages } = await reply.json();
    for (const id of ids) assert.equal(messages.filter(m => m.id === id).length, 1);
  }
  assert(!ids.some(id => cs.saw(id)), 'Third account received a private message.');
  assert.equal((await api(history, { cookie: c.cookie })).status, 404);
  if (receiptPath) {
    await writeFile(receiptPath, JSON.stringify({ origin, conversationId, ids }) + '\n', { mode: 0o600 });
  }
  console.log('PASS: readiness, 3 synthetic logins, bidirectional WebSockets, receipts, persisted history, third-account isolation.');
  if (previous) console.log('PASS: prior smoke messages persisted.');
} catch {
  // Do not print browser headers, session cookies, usernames, passwords or message bodies.
  console.error('Hosted smoke failed at: ' + stage);
  process.exitCode = 1;
} finally {
  for (const w of sockets) if (w.readyState < WebSocket.CLOSING) w.close();
  await Promise.allSettled(sessions.map(s => api('/api/session', { method: 'DELETE', cookie: s.cookie })));
}
