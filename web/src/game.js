import './game.css';
// All round state and result history come from the shared read-only API.
import { fetchSharedGameState, fetchSharedRoundHistory, verifyClosedRound } from './game-api.js';

const app = document.querySelector('#app');
const state = {
  phase: 'offline', multiplier: 1, phaseStart: performance.now(),
  // Round generation is server-only. If the shared API is unavailable, the UI
  // stays read-only instead of inventing a device-local round.
  apiConnected: false, sharedRound: null, sharedRoundId: null, sharedOffset: 0,
  history: [], mode: 'classic', ouSlot: 0
};

const ticketMarkup = i => `
  <section class="ticket" data-ticket="${i}" aria-label="Bet ticket ${i + 1}">
    <div class="ticket-top"><span class="ticket-label"><span class="ticket-number">0${i + 1}</span> BET SLIP</span><span class="ticket-note">PLAY MONEY</span></div>
    <div class="ticket-body">
      <div class="stake-side">
        <div class="field-label"><label for="stake-${i}">Bet amount</label><span>MIN 20 · MAX 150,000</span></div>
        <div class="amount-control"><button class="adjust" data-adjust="-1" aria-label="Decrease bet amount">−</button><div><span class="currency">₦</span><input id="stake-${i}" class="stake-input" type="number" min="20" max="150000" step="10" value="100" aria-label="Bet amount" /></div><button class="adjust" data-adjust="1" aria-label="Increase bet amount">+</button></div>
        <div class="presets"><button data-preset="100">100</button><button data-preset="500">500</button><button data-preset="1000">1,000</button><button data-preset="5000">5,000</button></div>
      </div>
      <button class="bet-button" data-bet="${i}"><strong>PLACE BET</strong><span>₦100.00</span></button>
    </div>
    <button class="next-bet-button" data-next-bet="${i}" hidden></button>
    <div class="ticket-options"><label class="toggle-label"><input type="checkbox" data-auto-bet="${i}"><span class="switch"></span> Auto bet</label><div class="auto-cash"><label class="toggle-label"><input type="checkbox" data-auto-cash="${i}"><span class="switch"></span> Auto cashout</label><div class="cash-target"><input type="number" min="1.01" max="1000" step="0.01" value="2.00" data-target="${i}" aria-label="Auto cashout multiplier for bet ${i + 1}"><span>×</span></div></div></div>
  </section>`;


const ouMarkup = i => `
  <section class="ou-slip" data-ou-slip="${i}" ${i ? 'hidden' : ''} aria-label="Over Under bet ${i + 1}">
    <div class="ou-fields">
      <div class="ou-field"><div class="field-label"><label for="ou-stake-${i}">Bet amount</label><span>MIN 20 · MAX 150,000</span></div>
        <div class="amount-control"><button data-ou-adjust="stake:-10" aria-label="Decrease O/U bet amount">−</button><div><span class="currency">₦</span><input id="ou-stake-${i}" data-ou-stake="${i}" type="number" min="20" max="150000" step="10" value="100" aria-label="Over Under bet amount"></div><button data-ou-adjust="stake:10" aria-label="Increase O/U bet amount">+</button></div>
        <div class="presets"><button data-ou-preset="50">50</button><button data-ou-preset="100">100</button><button data-ou-preset="500">500</button><button data-ou-preset="5000">5,000</button></div>
      </div>
      <div class="ou-field"><div class="field-label"><label for="ou-coeff-${i}">Flight coefficient</label><span>1.10× – 100.00×</span></div>
        <div class="amount-control"><button data-ou-adjust="coeff:-0.1" aria-label="Decrease coefficient">−</button><div><input id="ou-coeff-${i}" data-ou-coeff="${i}" type="number" min="1.1" max="100" step="0.01" value="1.50" aria-label="Flight coefficient"><span class="currency">×</span></div><button data-ou-adjust="coeff:0.1" aria-label="Increase coefficient">+</button></div>
        <p class="ou-explainer">Over includes the selected coefficient. Under is below it.</p>
      </div>
    </div>
    <p class="ou-status" data-ou-status="${i}">Predict where the next flight ends.</p>
    <div class="ou-actions"><button class="ou-over" data-ou-bet="over" data-slot="${i}"><strong>OVER</strong><small></small></button><button class="ou-under" data-ou-bet="under" data-slot="${i}"><strong>UNDER</strong><small></small></button><button class="ou-cancel" data-ou-cancel="${i}" hidden>Cancel next-round bet</button></div>
  </section>`;

app.innerHTML = `
  <header class="topbar"><div class="top-inner">
    <a href="./" class="brand" aria-label="HeroBet home"><span class="brand-mark">H<span>✦</span></span><span>HERO<span>BET</span><small>THE GAME IS ON</small></span></a>
    <div class="header-center"><span class="live-dot"></span> YOUR NEXT ADVENTURE AWAITS</div>
    <div class="header-right"><a class="game-nav-link" href="./">Home</a><a class="game-nav-link" href="./dashboard.html">Dashboard</a><div class="balance"><span>GAME MODE</span><strong id="balance">SHARED VIEW</strong><span class="sync-status">READ ONLY</span></div><button class="reset-btn" id="reset" disabled>ROUND VIEW ONLY</button></div>
  </div></header>
  <div id="gameLoading" class="game-loading" role="status"><div><span class="game-loading-icon">✦</span><strong id="gameLoadingText">PREPARING YOUR FLIGHT…</strong><p id="gameLoadingDetail">Connecting to the shared round service.</p><a href="./">Back to home</a></div></div><main class="layout">
    <div class="page-heading"><div><div class="eyebrow"><span></span> THE ULTIMATE CRASH GAME</div><h1>SUPER <em>HERO</em><span class="heading-star">✦</span></h1><p id="gameSummary">Connecting to the shared practice-round service. This device will not generate its own results.</p><button class="game-retry" id="retryGame" hidden>Retry shared connection</button></div><div class="demo-pill"><span></span> FREE PLAY MODE</div></div>
    <div class="content-grid"><div class="main-column">
      <section class="game-shell" aria-label="Super Hero game">
        <div class="game-toolbar"><div class="game-title"><span class="game-icon">✦</span><div><strong>SUPER HERO</strong><small>THE SKY IS NOT THE LIMIT</small></div></div><div class="toolbar-right"><span class="round-indicator" id="roundIndicator"><i></i> CONNECTING TO SHARED ROUNDS</span><span class="sound-mark" title="Sound is off">♪ <small>OFF</small></span></div></div>
        <div class="history-bar"><span class="history-label">PREVIOUS FLIGHTS <span>↗</span></span><div id="history" class="history-list"><span class="history-empty">Waiting for shared round results</span></div></div>
        <div class="flight-scene" id="scene"><div class="scene-grid"></div><div class="scene-overlay"></div><div class="flight-art" aria-hidden="true"></div><div class="scene-top"><span><i></i> HERO FLIGHT</span><span>ROUND IN PROGRESS</span></div><div class="flight-center"><div id="phaseLabel" class="phase-label">WAITING FOR SHARED ROUNDS</div><div id="multiplier" class="multiplier">—</div><div id="phaseMessage" class="phase-message">No round is generated on this device.</div><div class="progress-track" id="progressTrack"><div id="progress"></div></div></div><div class="scene-bottom"><span>✦ &nbsp; THE SKY IS YOURS</span><span>HERO<span class="gold">BET</span> / 01</span></div></div>
        <div class="game-foot"><div><span class="foot-icon">✧</span><span><strong>HOW TO PLAY</strong><small>Shared results only · betting is not enabled.</small></span></div><button id="howBtn">Game rules <span>↗</span></button></div>
      </section>
      <div class="section-heading"><div><span class="section-index">01 / BETTING STATUS</span><h2>Server betting is offline<span>.</span></h2></div><p>Round results are shared; bets are not enabled.</p></div>
      <div class="mode-tabs" role="tablist" aria-label="Game mode"><button role="tab" data-mode="classic" aria-selected="true" class="active">Classic</button><button role="tab" data-mode="ou" aria-selected="false">O/U <span>OVER / UNDER</span></button></div>
      <div class="tickets" id="classicPanel">${ticketMarkup(0)}${ticketMarkup(1)}</div>
      <section class="ou-panel" id="ouPanel" hidden><div class="ou-heading"><div><span class="section-index">PREDICT THE FLIGHT</span><h3>Over or under<span>.</span></h3><p>Pick a coefficient and predict where the next flight will end.</p></div><span class="ticket-note">PLAY MONEY</span></div><div class="ou-slot-tabs" role="tablist" aria-label="Over Under bet slip"><button data-ou-slot="0" role="tab" aria-selected="true" class="active">Bet 1</button><button data-ou-slot="1" role="tab" aria-selected="false">Bet 2</button></div>${ouMarkup(0)}${ouMarkup(1)}</section>
    </div>
    <aside class="side-column"><section class="activity-panel"><div class="panel-heading"><div><span class="section-index">SHARED FLIGHT LOG</span><h2>Round results<span>.</span></h2></div><span class="activity-icon">↗</span></div><p class="panel-description">Latest published results, identical across devices.</p><div class="table-head"><span>ROUND</span><span>TYPE</span><span>CRASH</span></div><div id="betList" class="bet-list"></div><div class="activity-foot" id="activityFoot"><span class="live-dot"></span> WAITING FOR SHARED ROUND SERVICE</div></section>
      <section class="guide-card"><div class="guide-icon">✦</div><div><span class="section-index">FIRST TIME FLYING?</span><h3>One shared flight.</h3><p>Every connected device reads the same server round and published result. Betting is not enabled.</p><button id="guideBtn">Round fairness <span>↗</span></button></div></section>
      <div class="responsible"><span>18+</span><p><strong>PLAY RESPONSIBLY</strong><br>This is a play-money demo. No real money can be deposited or won.</p></div>
    </aside></div>
    <footer><span>© 2026 HEROBET <b>✦</b> MADE FOR THE MOMENT.</span><span>DEMO GAME · NO REAL MONEY</span></footer>
  </main><div id="toast" class="toast" role="status" aria-live="polite"></div>
  <dialog id="rules"><div class="dialog-head"><span class="section-index">THE BASICS</span><button id="closeRules" aria-label="Close rules">×</button></div><h2>One shared flight<span>.</span></h2><p>Every connected device reads the same round and result from the shared server.</p><ol><li>The server stores each round and its outcome in the shared database; reloading a page does not create a new round.</li><li>All clients read the same round ID, phase, multiplier, and published crash result.</li><li>If the shared service is unavailable, this page waits and retries. It does not generate a local result.</li><li>Betting and cashout are disabled until server-side bet and settlement endpoints are available.</li></ol><div class="dialog-note">A shared result prevents devices from seeing different outcomes, but does not by itself prove unbiased randomness. This is a practice-only foundation, not an independently audited fairness system.</div><button class="dialog-action" id="gotIt">GOT IT <span>↗</span></button></dialog>`;

const $ = selector => document.querySelector(selector);
const escape = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let gameStarted = false;
async function startGame() {
  if (gameStarted) return;
  gameStarted = true;
  $('#gameLoading').hidden = false;
  $('#retryGame').hidden = true;
  $('#gameLoadingText').textContent = 'CONNECTING TO SHARED ROUNDS…';
  $('#gameLoadingDetail').textContent = 'Every device reads results from the same server.';

  let sharedReady = false;
  for (let attempt = 0; attempt < 3 && !sharedReady; attempt++) {
    try { await refreshSharedState(); sharedReady = true; }
    catch (error) {
      if (attempt < 2 && /503/.test(String(error?.message || ''))) await new Promise(resolve => setTimeout(resolve, 350));
      else break;
    }
  }
  if (!sharedReady) {
    state.apiConnected = false;
    state.phase = 'offline';
  }
  $('#gameLoading').hidden = true;
  $('#reset').disabled = true;
  render();
  // Keep retrying the shared service. Never fall back to a browser-generated round.
  startSharedPolling();
}

let sharedPollTimer, historyRoundId = null;
async function refreshSharedState() {
  const snapshot = await fetchSharedGameState();
  const round = snapshot.round;
  const changedRound = state.sharedRoundId !== round.id;
  state.apiConnected = true;
  state.sharedRound = round;
  state.sharedRoundId = round.id;
  state.sharedOffset = snapshot.serverTime - Date.now();
  state.phase = round.phase === 'scheduled' ? 'waiting' : round.phase;
  state.multiplier = Number.isFinite(round.multiplier) ? round.multiplier : 1;
  if (changedRound) $('#roundIndicator').innerHTML = `<i></i> GLOBAL ROUND #${escape(round.id)}`;
  if (historyRoundId !== round.id) {
    try {
      const history = await fetchSharedRoundHistory(8);
      state.history = (await Promise.all(history.map(async item => ({
        id: String(item.id),
        crashMultiplier: Number(item.crashMultiplier),
        commitmentVerified: await verifyClosedRound(item),
      })))).filter(item => Number.isFinite(item.crashMultiplier)).slice(0, 8);
      historyRoundId = round.id;
    } catch {
      state.history = [];
      historyRoundId = null;
    }
  }
}
function startSharedPolling() {
  clearTimeout(sharedPollTimer);
  const poll = async () => {
    try {
      await refreshSharedState();
    } catch {
      state.apiConnected = false;
      state.history = [];
      historyRoundId = null;
    }
    render();
    sharedPollTimer = setTimeout(poll, 600);
  };
  poll();
}

let toastTimer;
function notify(message) { const el = $('#toast'); el.textContent = message; el.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('show'), 3000); }
let lastList = '';
function render() {
  const roundAvailable = state.apiConnected && Boolean(state.sharedRound);
  const phase = roundAvailable ? state.phase : 'offline';
  $('#retryGame').hidden = roundAvailable;
  $('#gameSummary').textContent = roundAvailable
    ? 'Every connected device reads this same server-timed practice round. Betting is not enabled.'
    : 'Waiting for the shared round service. This device will not generate its own results.';
  $('#roundIndicator').innerHTML = roundAvailable
    ? `<i></i> GLOBAL ROUND #${escape(state.sharedRoundId || '')}`
    : state.sharedRound ? '<i></i> SHARED FEED RECONNECTING' : '<i></i> WAITING FOR SHARED ROUNDS';
  $('#activityFoot').innerHTML = roundAvailable
    ? '<span class="live-dot"></span> SHARED PRACTICE ROUND · BET API NOT ENABLED'
    : '<span class="live-dot"></span> WAITING FOR SHARED ROUND SERVICE';

  const scene = $('#scene');
  scene.classList.toggle('offline', !roundAvailable);
  scene.classList.toggle('crashed', phase === 'crashed' || phase === 'finished');
  scene.classList.toggle('waiting', phase === 'waiting');
  scene.classList.toggle('flying', phase === 'flying');
  $('#phaseLabel').textContent = !roundAvailable
    ? state.sharedRound ? 'RECONNECTING TO SHARED ROUND' : 'WAITING FOR SHARED ROUNDS'
    : phase === 'waiting' ? 'GET READY FOR TAKEOFF' : phase === 'crashed' ? 'FLEW AWAY!' : phase === 'finished' ? 'ROUND COMPLETE' : 'THE HERO IS FLYING';
  $('#multiplier').innerHTML = roundAvailable ? `${state.multiplier.toFixed(2)}<span>×</span>` : '—';
  $('#phaseMessage').textContent = roundAvailable
    ? phase === 'waiting' ? 'Shared practice round · betting is not enabled' : phase === 'crashed' || phase === 'finished' ? 'Shared crash result · the next round is server generated' : 'Shared practice flight · betting is not enabled'
    : state.sharedRound ? 'The shared feed is interrupted. Reconnecting; no local result is generated.' : 'Waiting for the central service. No local result is generated.';
  let progress = 0;
  if (roundAvailable && phase === 'waiting') {
    const round = state.sharedRound;
    progress = ((Date.now() + state.sharedOffset - round.startsAt) / Math.max(1, round.bettingClosesAt - round.startsAt)) * 100;
  }
  $('#progressTrack').hidden = !roundAvailable || phase !== 'waiting';
  $('#progress').style.width = `${Math.max(0, Math.min(100, progress))}%`;
  $('.scene-top span:last-child').textContent = !roundAvailable
    ? 'SHARED SERVER REQUIRED'
    : phase === 'waiting' ? 'NEXT ROUND SOON' : phase === 'crashed' || phase === 'finished' ? 'FLIGHT ENDED' : 'ROUND IN PROGRESS';
  $('#history').innerHTML = state.history.length
    ? state.history.map(round => {
      const multiplier = round.crashMultiplier;
      return `<span class="history-chip ${multiplier >= 10 ? 'pink' : multiplier >= 2 ? 'purple' : 'blue'}" title="Round #${escape(round.id)} · ${round.commitmentVerified ? 'seed and result match' : 'reveal not verified'}">${multiplier.toFixed(2)}×</span>`;
    }).join('')
    : '<span class="history-empty">Waiting for shared round results</span>';

  [0, 1].forEach(i => {
    const button = $(`[data-bet="${i}"]`), nextButton = $(`[data-next-bet="${i}"]`);
    button.classList.remove('cashout', 'cancel');
    button.innerHTML = '<strong>SERVER BETTING OFF</strong><small>Shared results only</small>';
    nextButton.hidden = true;
    nextButton.textContent = 'Server betting is not enabled';
  });
  [0, 1].forEach(i => {
    const slip = $(`[data-ou-slip="${i}"]`);
    slip.hidden = state.ouSlot !== i;
    slip.querySelectorAll('input, [data-ou-adjust], [data-ou-preset]').forEach(el => { el.disabled = true; });
    slip.querySelectorAll('[data-ou-bet]').forEach(button => {
      button.querySelector('small').textContent = 'Server betting off';
    });
    slip.querySelector('[data-ou-cancel]').hidden = true;
    $(`[data-ou-status="${i}"]`).textContent = 'Shared round viewer · betting is not enabled.';
  });
  const listKey = JSON.stringify(state.history);
  if (listKey !== lastList) {
    lastList = listKey;
    $('#betList').innerHTML = state.history.length
      ? state.history.map(round => `<div class="bet-row"><span><i class="player-avatar">✦</i><span><strong>Round #${escape(round.id)}</strong><small>${round.commitmentVerified ? 'Seed and crash result match' : 'Reveal not verified'}</small></span></span><b>CRASH</b><strong>${round.crashMultiplier.toFixed(2)}×</strong></div>`).join('')
      : '<div class="empty-state"><div class="empty-orbit">✦</div><strong>Waiting for shared rounds</strong><p>Published results will be<br>the same for every device.</p></div>';
  }
  const betControls = '[data-bet], [data-next-bet], [data-ou-bet], [data-ou-cancel], [data-adjust], [data-preset], .stake-input, [data-auto-bet], [data-auto-cash], [data-target], [data-ou-adjust], [data-ou-preset], [data-ou-stake], [data-ou-coeff]';
  app.querySelectorAll(betControls).forEach(control => { control.disabled = true; });
  $('#reset').disabled = true;
}
app.addEventListener('click', e => {
  if (!gameStarted && !e.target.closest('#retryGame')) return;
  if (e.target.closest('[data-bet], [data-next-bet], [data-ou-bet], [data-ou-cancel], [data-adjust], [data-preset], [data-auto-bet], [data-auto-cash], [data-target], [data-ou-adjust], [data-ou-preset], [data-ou-stake], [data-ou-coeff]')) {
    notify(state.apiConnected ? 'This is a shared-round viewer; server betting is not enabled.' : 'The shared round service is offline. No local round is generated.');
    return;
  }
  const mode = e.target.closest('[data-mode]');
  if (mode) {
    state.mode = mode.dataset.mode;
    document.querySelectorAll('[data-mode]').forEach(el => {
      const active = el === mode;
      el.classList.toggle('active', active);
      el.setAttribute('aria-selected', String(active));
    });
    $('#classicPanel').hidden = state.mode !== 'classic';
    $('#ouPanel').hidden = state.mode !== 'ou';
    return;
  }
  const slot = e.target.closest('[data-ou-slot]');
  if (slot) {
    state.ouSlot = Number(slot.dataset.ouSlot);
    document.querySelectorAll('[data-ou-slot]').forEach(el => {
      const active = el === slot;
      el.classList.toggle('active', active);
      el.setAttribute('aria-selected', String(active));
    });
    render();
    return;
  }
});
$('#howBtn').addEventListener('click', () => $('#rules').showModal());
$('#guideBtn').addEventListener('click', () => $('#rules').showModal());
$('#closeRules').addEventListener('click', () => $('#rules').close());
$('#gotIt').addEventListener('click', () => $('#rules').close());
$('#retryGame').addEventListener('click', startSharedPolling);
render(); startGame();
