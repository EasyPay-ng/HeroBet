# Game API — Step 2: connect the game screen to shared state

`web/src/game.js` uses the API round id, phase, multiplier, and server timing to render the shared practice flight. It polls every 600 ms through `/api`; Vite proxies that path to the local API in development. For a static deployment, set `VITE_GAME_API_URL` to the hosted API origin and allow the site origin in the API's `ALLOWED_ORIGINS`. Completed round history is loaded from `GET /api/game/rounds`.

If the API is unavailable at startup or drops during a round, the page shows a waiting/reconnecting state and does not generate or display device-local results. Cached round history is hidden until the shared feed reconnects; the page retries the central API automatically. Betting controls remain disabled in both states.

The bet inputs, reset button, cashout, auto-bet and O/U actions are disabled. This is intentional: the API currently has no bet/cashout endpoints, and local client settlement must not masquerade as a shared wager. Legacy demo balances and bet history remain separate account data; the shared viewer does not read or settle them.

## Verify once the API is running

1. Start the standalone services from `api/` using `docker compose up --build`.
2. Start Vite from `web/` with `npm run dev`.
3. Open `/game.html` in two separate browsers. Both should show the same `GLOBAL ROUND` id, phase, multiplier, and round history.
4. Stop the API and reload one client. It should show `WAITING FOR SHARED ROUNDS` with no multiplier. Restart the API; the client should reconnect to the same persisted round feed.

The API is still read-only. The next backend phase is authenticated, transactional demo betting with server-side cutoffs, cashout decisions, settlement, and idempotency. It must be tested before any wallet or real-money integration.
