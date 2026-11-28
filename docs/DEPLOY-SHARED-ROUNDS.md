# Deploy shared rounds without a terminal

The repository includes a Render Blueprint at `render.yaml`. It describes three
resources in Frankfurt: a persistent PostgreSQL database, the public read-only
API, and the background round worker. Render builds and runs the Node services
from `api/`; the API applies the database migration before starting.

## Before deploying

1. Merge the Blueprint into the repository's `main` branch so Render can read
   `render.yaml` there.
2. Create or sign in to Render in a browser and connect your GitHub account to
   the `EasyPay-ng/HeroBet` repository.
3. Review the resources and current plan charges before applying the Blueprint.
   The API and worker use always-on service plans, and PostgreSQL uses persistent
   storage; these are not a free, sleeping demo configuration.

## Create the backend

1. In Render, create a new **Blueprint** from `EasyPay-ng/HeroBet` and select
   `main`. Render should detect `render.yaml` and list the API, worker, and
   database resources.
2. Apply the Blueprint. Wait until the database is ready and the API health
   check passes. In the API logs, the migration should complete and the worker
   should log that it started and is creating shared practice rounds.
3. Open the API service in Render and copy its public HTTPS origin. Use the
   origin only, for example `https://herobet-game-api.example.onrender.com`—do
   not add `/api` or a trailing path.

The Blueprint allows the standard GitHub Pages origin
`https://easypay-ng.github.io`. If the site uses a custom domain, change the API
service's `ALLOWED_ORIGINS` environment variable in Render to the exact browser
origin (scheme and hostname only, with no path), then redeploy the API.

## Connect GitHub Pages

1. Open the repository on GitHub and go to **Settings → Secrets and variables →
   Actions → Variables**.
2. Add a repository variable named `VITE_GAME_API_URL` and set its value to the
   API's HTTPS origin copied from Render.
3. Open **Actions → Build & deploy HeroBet Markets** and run the workflow on
   `main` (or let the next push to `main` trigger it). The build embeds the API
   origin in the static game client.
4. After Pages deploys, open the game page. It should show a shared round ID and
   the same published results on every device using that site.

## Verify

- Open `https://<your-api-origin>/api/health`; it should report an available API
  and connected database.
- Open `https://<your-api-origin>/api/game/state`; it should return a shared
  round ID, phase, and server time.
- Check the Render worker logs if rounds stop advancing. The API, worker, and
  database must remain running for continuous shared rounds.

If the frontend still says **Waiting for the shared round service**, check that
`VITE_GAME_API_URL` contains the correct API origin, Pages has been rebuilt since
that variable was set, and `ALLOWED_ORIGINS` includes the site's actual origin.

This deployment only publishes shared practice rounds. Betting and settlement
remain disabled. A shared result means devices use the same outcome; it does
not, by itself, prove unbiased randomness or replace an independent fairness
audit.
