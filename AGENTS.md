# Fin-Man

Personal finance app: Angular web app in an Nx workspace (`fin-man-web/`), NestJS API (`server/`), MongoDB.

## Commands
1. Database: `docker compose -f docker-compose.dev.yml up -d`
2. API, in `server/`: `npm run start:dev` (port 3000)
3. Web app, in `fin-man-web/`: `npm start` (port 4200)

Before saying a change is done, run `npm test` and `npm run build` in each part you changed. The pipeline runs the same.
In `server/`, `npm run lint` rewrites files. Use `npm run lint:ci` to only check. It already reports errors, so don't add new ones.

## Structure
- API: one folder per area in `server/src/`, with a controller (routes) and a service (rules)
- Web app: one folder per area in `fin-man-web/src/app/`: screen, then service (holds the data), then API client

## Rules
- **Pushing to `main` deploys to the Raspberry Pi.** Commit or push only when asked.
- **Never run `docker compose down -v`.** It erases the database.
- This repository is public. Keep personal data, real amounts, keys and unfixed security problems out of code, commits and issues.
- Account balances are stored, not calculated. Anything that adds, edits or deletes a transaction must also correct the balance. Test that.
- Transactions refer to accounts and people by name, not by id.
- Don't run the npm servers and the full Docker stack together. They use the same ports.
