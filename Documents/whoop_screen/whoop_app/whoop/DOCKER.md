# Run the whole app in one Docker container

A single container builds the React frontend and serves it together with the WHOOP
data/OAuth API from one Node process on port **8080**. Only WHOOP's official API is
called — no third parties.

## Build & run

```bash
# from this folder (the one with the Dockerfile)
docker build -t whoop-app .

docker run -p 8080:8080 \
  -e WHOOP_CLIENT_ID=your_client_id \
  -e WHOOP_CLIENT_SECRET=your_client_secret \
  -e WHOOP_REDIRECT_URI=http://localhost:8080/callback \
  -v whoop-data:/data \
  whoop-app
```

Then open <http://localhost:8080>, click connect, and log in to WHOOP once.
(Your Client ID/Secret are also baked in as defaults, so the `-e` lines are optional
for local use. The `-v whoop-data:/data` volume keeps you logged in across restarts.)

Make sure the redirect URI is registered in your WHOOP developer app:
`http://localhost:8080/callback` (or your public URL when hosting).

## Environment variables

| Variable | Purpose | Default |
|---|---|---|
| `WHOOP_CLIENT_ID` / `WHOOP_CLIENT_SECRET` | Your WHOOP app credentials | baked-in fallback |
| `WHOOP_REDIRECT_URI` | OAuth callback (must match WHOOP app) | `http://localhost:8080/callback` |
| `PORT` | Port to listen on | `8080` |
| `WHOOP_TOKEN_FILE` | Where the login token is stored | `/data/whoop_tokens.json` |
| `STATIC_DIR` | Built frontend served by the server | `/app/frontend/dist` |

## Hosting

Set `WHOOP_REDIRECT_URI=https://your-domain/callback`, register that exact URL in the
WHOOP dashboard, and put the container behind an HTTPS reverse proxy (WHOOP requires
HTTPS for non-localhost redirect URIs). Everything else is served on the one port.

## How it works

- The frontend is built with `VITE_API_URL=""`, so it makes same-origin requests
  (`/api/whoop/days`, `/login`, …) to the container that served it.
- `backend/whoop_server.js` serves `STATIC_DIR` as static files with an SPA fallback,
  and handles OAuth + the WHOOP API. The backend uses only Node built-ins, so the
  runtime image needs no `npm install`.
