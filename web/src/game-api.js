// Public, read-only shared-round API. In development, requests use the same-origin
// /api path that Vite proxies to the local API. Static deployments can set
// VITE_GAME_API_URL to the hosted API origin.
const GAME_API_BASE_URL = String(import.meta.env?.VITE_GAME_API_URL || '').trim().replace(/\/+$/, '');

async function getJson(path, timeoutMs = 2_000) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(`${GAME_API_BASE_URL}${path}`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      cache: 'no-store',
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`Game API returned ${response.status}`);
    return await response.json();
  } finally {
    clearTimeout(timeout);
  }
}

export async function fetchSharedGameState() {
  const data = await getJson('/api/game/state');
  if (!data || !Number.isFinite(data.serverTime) || !data.round || !['waiting', 'flying', 'crashed', 'finished'].includes(data.round.phase)) {
    throw new Error('Game API returned invalid round state');
  }
  return data;
}

export async function fetchSharedRoundHistory(limit = 8) {
  const data = await getJson(`/api/game/rounds?limit=${encodeURIComponent(limit)}`);
  if (!Array.isArray(data?.rounds)) throw new Error('Game API returned invalid round history');
  return data.rounds;
}

// Verify a closed round's seed against its SHA-256 commitment and recompute
// the crash point. This checks internal consistency of the published reveal; it
// does not prove the commitment was externally recorded before play or that the
// server selected the seed without bias.
export async function verifyClosedRound(round) {
  if (!round || typeof round.seed !== 'string' || !/^[0-9a-f]{64}$/i.test(round.seed)) return false;
  if (typeof round.commitment !== 'string' || !/^[0-9a-f]{64}$/i.test(round.commitment)) return false;
  const crashMultiplier = Number(round.crashMultiplier);
  if (!Number.isFinite(crashMultiplier)) return false;
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) return false;

  const bytes = Uint8Array.from(round.seed.match(/.{2}/g), pair => Number.parseInt(pair, 16));
  const digest = new Uint8Array(await subtle.digest('SHA-256', bytes));
  const commitment = Array.from(digest, byte => byte.toString(16).padStart(2, '0')).join('');
  if (commitment !== round.commitment.toLowerCase()) return false;

  const value = Number(BigInt(`0x${round.seed}`)) / Number(1n << 256n);
  const derivedCrashMultiplier = Math.min(
    1_000,
    Math.max(1.01, Math.floor(((1 - 0.03) / (1 - value)) * 100) / 100),
  );
  return crashMultiplier === derivedCrashMultiplier;
}
