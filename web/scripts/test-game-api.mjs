import assert from 'node:assert/strict';
import { createRoundSchedule, publicRound } from '../../api/src/rounds.js';
import { fetchSharedGameState, fetchSharedRoundHistory, verifyClosedRound } from '../src/game-api.js';

const startAt = 1_800_000_000_000;
const seed = '0000000000000000000000000000000000000000000000000000000000000001';
const schedule = createRoundSchedule(startAt, seed);
const round = { id: '1001', ...schedule };
const closedRound = publicRound(round, schedule.endsAt);

assert.equal(await verifyClosedRound(closedRound), true, 'a committed, correctly derived result verifies');
assert.equal(await verifyClosedRound({ ...closedRound, crashMultiplier: closedRound.crashMultiplier + 0.01 }), false, 'a changed crash result is rejected');
assert.equal(await verifyClosedRound({ ...closedRound, commitment: 'f'.repeat(64) }), false, 'a mismatched seed commitment is rejected');
assert.equal(await verifyClosedRound({ ...closedRound, seed: 'not-a-seed' }), false, 'malformed seeds are rejected');

const originalFetch = globalThis.fetch;
const requests = [];
const responses = [];
globalThis.fetch = async (url, options) => {
  requests.push({ url, options });
  return new Response(JSON.stringify(responses.shift()), { status: 200, headers: { 'Content-Type': 'application/json' } });
};
try {
  for (const [serverTime, expectedPhase] of [
    [schedule.startsAt, 'waiting'],
    [schedule.bettingClosesAt, 'flying'],
    [schedule.crashAt, 'crashed'],
    [schedule.endsAt, 'finished'],
  ]) {
    responses.push({ serverTime, round: publicRound(round, serverTime) });
    const snapshot = await fetchSharedGameState();
    assert.equal(snapshot.round.phase, expectedPhase, `API state accepts ${expectedPhase} phase`);
  }

  responses.push({ serverTime: schedule.endsAt, rounds: [closedRound] });
  const history = await fetchSharedRoundHistory(8);
  assert.deepEqual(history, [closedRound], 'API history returns published closed rounds');
  assert.equal(requests[0].url, '/api/game/state', 'development uses the same-origin API path');
  assert.match(requests.at(-1).url, /\/api\/game\/rounds\?limit=8$/);
  assert.equal(requests[0].options.cache, 'no-store');
} finally {
  globalThis.fetch = originalFetch;
}

console.log('Game API tests passed: API contract, closed-round reveal consistency, and crash-result derivation.');
