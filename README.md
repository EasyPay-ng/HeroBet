# HeroBet — Super Hero

HeroBet is a play-money Super Hero shared-round viewer prototype, with a public
homepage, separate player lobby, email/password signup and login, account
dashboard, NGN wallet, and manual bank-transfer administration. The game reads
round state and results from a shared Node/PostgreSQL service. Betting and
settlement controls remain disabled until server-side bet endpoints are built.

Legacy signed-in demo balances and up to 30 saved demo bets may remain in
`demoPlayers/{uid}`. The shared-round viewer does not read or settle them. The
dashboard's **Total Balance** is separate: it comes from
`wallets/{uid}.balance` in Firestore. Super Hero never spends this wallet.

## Manual payments and admin

Users transfer NGN to the receiving bank account configured by the admin, then
submit a deposit request and transfer reference. The admin verifies the bank
transfer and approves or rejects it in `admin.html`. Approval credits the wallet
and writes an immutable transaction in one Firestore transaction. Withdrawal
requests include the user's bank details; after paying manually, the admin marks
the request paid and the wallet is debited in the same transaction.

The designated admin is `beniwealth70@gmail.com`. A successful login with that
email goes directly to `admin.html`. The admin page configures the receiving
account, displays live requests and wallets, and processes reviews directly from
the browser. **No Cloud Functions, Admin SDK service, or automatic payment
provider is used.** Firestore rules restrict wallet and request review writes to
that admin email. See [Firebase setup](docs/SETUP-FIREBASE.md).

Guests can view shared rounds without signing in. Every device reads the same
round state and published results from the central API; clients do not generate
local rounds. If the API is unavailable, the game waits and retries instead of
showing a different outcome. Legacy demo account balances and bet records are
still client-writable and are not used by the shared-round viewer. **Super Hero
remains play money.** Manual bank transfers require real-world verification by
the admin; the app cannot confirm that money arrived. Production wagering still
requires a trusted betting and ledger service, independent fairness audits,
licensing, age verification, and other protections. The bottom-nav Home opens a
dedicated player lobby (not the public index). The Node/PostgreSQL API and worker
foundation is in `api/`, but a public production endpoint, managed database,
worker deployment, and operational monitoring are not configured or verified.
Production users will see the same rounds only after every client is configured
to use the same running service. Real-money wagers, loyalty accrual, and referral
commissions remain disabled. See [global game and rewards launch gates](docs/GLOBAL-GAME-AND-REWARDS.md)
and [API setup](docs/GAME-API-STEP-1.md). The API remains read-only and does not
yet place or settle bets.

## Setup and run

```bash
cd web
npm install
npm run dev
npm test
npm run build
```

The Firebase project must have Email/Password authentication and Firestore
enabled, its hosting domains authorized, and the provided Firestore rules
deployed. See [Firebase setup](docs/SETUP-FIREBASE.md). To view shared rounds
locally, run `docker compose up --build` from `api/` before opening the Vite
site. For a browser-only hosted setup, use the [Render deployment guide](docs/DEPLOY-SHARED-ROUNDS.md)
and the repository's `render.yaml` Blueprint. A static deployment needs an
always-on API/worker and persistent PostgreSQL; set the GitHub Actions variable
`VITE_GAME_API_URL` to the API origin and configure `ALLOWED_ORIGINS` to include
the site's origin. Without the shared service, clients wait rather than generate
separate rounds. The legacy trading source remains for reference and is no
longer loaded by the site.

The shared-round API currently publishes practice outcomes only. It does not
accept wagers or calculate payouts; the round result is identical for all
connected clients, but this prototype is not an independently audited fairness
system.
