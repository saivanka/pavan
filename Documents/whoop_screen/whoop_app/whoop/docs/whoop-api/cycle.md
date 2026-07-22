# Cycle

Docs: <https://developer.whoop.com/docs/developing/user-data/cycle>

A **physiological cycle** is WHOOP's "day" (typically wake to wake). It carries the
day **Strain**, calories, and heart-rate summary. Recovery attaches to a cycle.

## Endpoints

| Method | Path | Scope |
|---|---|---|
| GET | `/v2/cycle` | `read:cycles` |
| GET | `/v2/cycle/{cycleId}` | `read:cycles` |
| GET | `/v2/cycle/{cycleId}/recovery` | `read:recovery` |

## Object

```json
{
  "id": 93845,
  "user_id": 10129,
  "created_at": "2022-04-24T11:25:44.774Z",
  "updated_at": "2022-04-24T14:25:44.774Z",
  "start": "2022-04-24T02:25:44.774Z",
  "end": "2022-04-24T10:25:44.774Z",
  "timezone_offset": "-05:00",
  "score_state": "SCORED",
  "score": {
    "strain": 5.2951527,
    "kilojoule": 8288.297,
    "average_heart_rate": 68,
    "max_heart_rate": 141
  }
}
```

| Field | Type | Notes |
|---|---|---|
| `id` | integer | Cycle id |
| `start` / `end` | date-time | `end` is **null** for the current (in-progress) cycle |
| `timezone_offset` | string | e.g. `-05:00` — use to compute local day |
| `score_state` | enum | `SCORED` / `PENDING_SCORE` / `UNSCORABLE` |
| `score.strain` | number | Day strain, **0–21** (logarithmic) |
| `score.kilojoule` | number | Energy expended (kJ). kcal = kJ ÷ 4.184 |
| `score.average_heart_rate` | integer | bpm |
| `score.max_heart_rate` | integer | bpm |

## App mapping

- `Day Strain` ← `score.strain`
- `Energy burned (cal)` ← `round(score.kilojoule / 4.184)`
- `Average HR (bpm)` / `Max HR (bpm)` ← `score.average_heart_rate` / `max_heart_rate`
- Day key ← local date of `start` (using `timezone_offset`)
