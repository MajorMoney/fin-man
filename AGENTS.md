# Fin-Man

Personal finance app: Angular web app in an Nx workspace (`fin-man-web/`), NestJS API (`server/`), MongoDB.

Vault note: `~/Vault/Projects/Fin-Man.md`, for how it works, where it stands, decisions and next steps. This file is only for how to work on the code.

## Commands
1. Database: `docker compose -f docker-compose.dev.yml up -d`
2. API, in `server/`: `npm run start:dev` (port 3000)
3. Web app, in `fin-man-web/`: `npm start` (port 4200)

Before saying a change is done, run `npm test` and `npm run build` in each part you changed. The pipeline runs the same.
The API tests need the database running. They create their own temporary one and never touch your data. `MONGO_TEST_URI` points them at another server.
If you change `fin-man-web/nginx.conf` or `docker-compose.pi.yml`, also run `fin-man-web/nginx.test.sh`. It needs Docker and `jq`.
In `server/`, `npm run lint` rewrites files. Use `npm run lint:ci` to only check. It already reports errors, so don't add new ones.

## Structure
- API: one folder per area in `server/src/`, with a controller (routes) and a service (rules)
- Web app: one folder per area in `fin-man-web/src/app/`: screen, then service (holds the data), then API client

## Rules
- On the Pi the API is reachable only through the web app's address, under `/api`, and only from the home network. Don't publish its port there. In development it stays on port 3000.
- **Pushing to `main` deploys to the Raspberry Pi.** Commit or push only when asked.
- **Never run `docker compose down -v`.** It erases the database.
- This repository is public. Keep personal data, real amounts, keys and unfixed security problems out of code, commits and issues.
- Account balances are stored, not calculated. Anything that adds, edits or deletes a transaction must also correct the balance. Test that.
- Transactions and recurring rules refer to accounts and people by name, not by id. Renaming an account updates them; renaming a person doesn't yet.
- Don't run the npm servers and the full Docker stack together. They use the same ports.
