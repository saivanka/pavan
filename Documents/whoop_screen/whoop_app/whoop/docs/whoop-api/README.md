# WHOOP API Reference (v2)

Reference notes for the WHOOP Developer API as used by this app. Source of truth is
the OpenAPI spec: <https://api.prod.whoop.com/developer/doc/openapi.json>.
Official docs: <https://developer.whoop.com/docs/developing/user-data/>.

- Base URL: `https://api.prod.whoop.com/developer`
- Auth: OAuth 2.0 (Authorization Code + refresh). Send `Authorization: Bearer <token>`.
- All data endpoints are **read-only** GETs.

## OAuth 2.0

| Endpoint | URL |
|---|---|
| Authorize | `https://api.prod.whoop.com/oauth/oauth2/auth` |
| Token | `https://api.prod.whoop.com/oauth/oauth2/token` |

Authorization Code flow:

1. Redirect the user to the authorize URL with `client_id`, `redirect_uri`,
   `response_type=code`, `scope`, `state`.
2. WHOOP redirects back to `redirect_uri?code=...&state=...`.
3. Exchange the `code` at the token URL (`grant_type=authorization_code`) for
   `access_token` + `refresh_token`.
4. Refresh with `grant_type=refresh_token` (include `scope=offline`).

> Note: WHOOP's API sits behind Cloudflare. Requests must send a browser-like
> `User-Agent` header or they may be blocked with `error code: 1010`.

### Scopes

| Scope | Grants |
|---|---|
| `read:recovery` | Recovery scores (HRV, RHR, SpO₂, skin temp) |
| `read:sleep` | Sleep activities and stages |
| `read:workout` | Workout activities |
| `read:cycles` | Physiological cycles (day strain, calories) |
| `read:profile` | Basic profile (name, email) |
| `read:body_measurement` | Height, weight, max HR |
| `offline` | Returns a refresh token |

## Pagination

Collection endpoints return:

```json
{ "records": [ ... ], "next_token": "string-or-null" }
```

Query params: `limit` (max **25**), `start` (ISO 8601), `end` (ISO 8601),
`nextToken` (from the previous page's `next_token`). Loop until `next_token` is null.

## `score_state`

Every scored object carries a `score_state`:

| Value | Meaning |
|---|---|
| `SCORED` | `score` object is present and valid |
| `PENDING_SCORE` | Not yet scored; `score` may be null |
| `UNSCORABLE` | WHOOP could not score it; `score` is null |

Always check `score_state === "SCORED"` (or null-guard `score`) before reading metrics.

## Data model at a glance

- **Cycle** — a physiological "day" (wake→wake). Holds day **strain**, calories, avg/max HR.
- **Recovery** — one per cycle; references the night's `sleep_id`. HRV, RHR, SpO₂, skin temp, recovery %.
- **Sleep** — a sleep (or nap) activity with stage breakdown and sleep-need.
- **Workout** — an activity with strain, HR, calories, distance, HR zones.
- **User** — basic profile + body measurements.

See the per-resource files: [user](user.md), [cycle](cycle.md),
[recovery](recovery.md), [sleep](sleep.md), [workout](workout.md).

## How this app maps the API

The backend (`backend/whoop_lib.js`) fetches all collections, then `transform()`
reshapes them into a per-day object keyed by local date (`day_wise` schema) that the
frontend reads through `frontend/src/data/whoopStore.js`. A mapping table lives in each
resource doc under "App mapping".
