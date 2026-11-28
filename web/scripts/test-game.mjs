import assert from 'node:assert/strict';
import fs from 'node:fs';
import { JSDOM } from 'jsdom';

async function game(api = null) {
  const dom = new JSDOM('<div id="app"></div>', { url: 'https://example.com', runScripts: 'outside-only' });
  const w = dom.window;
  const account = { user: null };
  w.loadGameAccount = () => Promise.resolve(account);
  w.watchGameAccount = () => () => {};
  w.fetchSharedGameState = api
    ? () => api.getSnapshot ? api.getSnapshot() : Promise.resolve(api.snapshot)
    : () => Promise.reject(new Error('API offline'));
  w.fetchSharedRoundHistory = api
    ? () => api.getHistory ? api.getHistory() : Promise.resolve(api.history || [])
    : () => Promise.reject(new Error('API offline'));
  w.verifyClosedRound = round => Promise.resolve(round.commitmentVerified !== false);
  w.eval(fs.readFileSync(new URL('../src/game.js', import.meta.url), 'utf8').replace(/^import [^;]+;$/gm, ''));
  await new Promise(resolve => setTimeout(resolve, 0));
  const q = selector => w.document.querySelector(selector);
  return { w, q, close: () => w.close() };
}
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const now = Date.now();
const sharedSnapshot = {
  serverTime: now,
  round: {
    id: 'shared-841',
    phase: 'flying',
    startsAt: now - 12000,
    bettingClosesAt: now - 5000,
    multiplier: 1.47,
    commitment: 'a'.repeat(64),
  },
};
const sharedHistory = [{ id: 'shared-840', crashMultiplier: 2.4 }, { id: 'shared-839', crashMultiplier: 1.1 }];

{
  let offlineRequests = 0;
  const api = {
    getSnapshot: () => { offlineRequests++; return Promise.reject(new Error('API offline')); },
    getHistory: () => Promise.reject(new Error('API offline')),
  };
  const g = await game(api);
  assert.match(g.q('#roundIndicator').textContent, /WAITING FOR SHARED ROUNDS/);
  assert.match(g.q('#phaseLabel').textContent, /WAITING FOR SHARED ROUNDS/);
  assert.equal(g.q('#multiplier').textContent, '—', 'offline clients do not invent a multiplier');
  assert.equal(g.q('[data-bet="0"]').disabled, true, 'betting stays disabled without shared state');
  assert.equal(g.q('.stake-input').disabled, true, 'classic stake inputs stay disabled');
  assert.equal(g.q('[data-adjust]').disabled, true, 'classic stake adjustments stay disabled');
  assert.equal(g.q('[data-ou-bet="over"]').disabled, true, 'O/U stays disabled without shared state');
  assert.equal(g.q('#reset').disabled, true, 'local balances cannot be used to settle a separate round');
  assert.equal(g.q('#retryGame').hidden, false, 'offline viewers can manually retry the shared connection');
  const requestsBeforeManualRetry = offlineRequests;
  g.q('#retryGame').click();
  assert.ok(offlineRequests > requestsBeforeManualRetry, 'manual retry immediately requests shared state');
  await wait(650);
  assert.equal(g.q('#multiplier').textContent, '—', 'poll retries do not generate a browser-local result');
  assert.match(g.q('#phaseMessage').textContent, /No local result is generated/);
  g.close();
}

{
  const api = { snapshot: sharedSnapshot, history: sharedHistory };
  const [first, second] = await Promise.all([game(api), game(api)]);
  for (const client of [first, second]) {
    assert.match(client.q('#roundIndicator').textContent, /GLOBAL ROUND #shared-841/);
    assert.equal(client.q('#multiplier').textContent, '1.47×');
    assert.equal(client.q('[data-bet="0"]').disabled, true, 'shared view remains read-only until server betting exists');
    assert.match(client.q('#activityFoot').textContent, /SHARED PRACTICE ROUND/);
    assert.equal(client.q('#retryGame').hidden, true, 'retry is hidden while the shared feed is connected');
    assert.match(client.q('#history').textContent, /2.40×/);
  }
  assert.equal(first.q('#roundIndicator').textContent, second.q('#roundIndicator').textContent);
  assert.equal(first.q('#multiplier').textContent, second.q('#multiplier').textContent);
  assert.equal(first.q('#history').textContent, second.q('#history').textContent);
  first.close();
  second.close();
}

{
  let online = false;
  let snapshot = sharedSnapshot;
  const api = {
    getSnapshot: () => online ? Promise.resolve(snapshot) : Promise.reject(new Error('API offline')),
    getHistory: () => Promise.resolve(sharedHistory),
  };
  const g = await game(api);
  assert.equal(g.q('#multiplier').textContent, '—');
  online = true;
  await wait(650);
  assert.match(g.q('#roundIndicator').textContent, /GLOBAL ROUND #shared-841/, 'client reconnects to the central round feed');
  assert.equal(g.q('#multiplier').textContent, '1.47×');
  assert.equal(g.q('#retryGame').hidden, true);
  online = false;
  await wait(650);
  assert.match(g.q('#roundIndicator').textContent, /SHARED FEED RECONNECTING/);
  assert.equal(g.q('#multiplier').textContent, '—', 'stale client state is not presented as a live result');
  assert.match(g.q('#history').textContent, /Waiting for shared round results/, 'stale history is hidden while disconnected');
  assert.doesNotMatch(g.q('#betList').textContent, /Round #shared-840/, 'disconnected clients do not present cached results as current history');
  assert.equal(g.q('#retryGame').hidden, false, 'manual retry returns when the connection drops');
  g.close();
}

console.log('Game tests passed: fail-closed shared rounds, identical multi-client state, reconnects, and no device-local results.');
