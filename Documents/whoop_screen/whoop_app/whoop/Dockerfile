# ─────────────────────────────────────────────────────────────────────────────
# Single-container WHOOP app: one Node process serves the built React frontend
# AND the WHOOP data/OAuth API on one port (8080). Talks only to WHOOP's API.
# ─────────────────────────────────────────────────────────────────────────────

# Stage 1 — build the React (Vite) frontend
FROM node:20-slim AS build
WORKDIR /app/frontend
COPY frontend/package*.json ./
RUN npm install
COPY frontend/ ./
# Empty API base → frontend calls the same origin (/api/whoop/*) it is served from
ENV VITE_API_URL=""
RUN npm run build          # → /app/frontend/dist

# Stage 2 — runtime: backend (zero npm deps) serves API + static frontend
FROM node:20-slim
WORKDIR /app

# Backend needs only its own source (whoop_server/whoop_lib use Node built-ins)
COPY backend/package.json ./backend/package.json
COPY backend/whoop_server.js backend/whoop_lib.js ./backend/
# Built frontend from stage 1
COPY --from=build /app/frontend/dist ./frontend/dist

ENV STATIC_DIR=/app/frontend/dist \
    WHOOP_TOKEN_FILE=/data/whoop_tokens.json \
    FRONTEND_URL=/ \
    PORT=8080
RUN mkdir -p /data

EXPOSE 8080
WORKDIR /app/backend
CMD ["node", "whoop_server.js"]
