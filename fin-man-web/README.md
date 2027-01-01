# Fin-Man web app

The Angular app, in an Nx workspace. Setup and deploys are in the [main README](../README.md).

| Command | What it does |
|---|---|
| `npm start` | Runs on http://localhost:4200. Needs the API running |
| `npm test` | Runs the tests |
| `npm run build` | Builds into `dist/fin-man-web/` |
| `npm run lint` | Checks the code style |
| `./nginx.test.sh` | Checks who the web server answers. Needs Docker and `jq` |
