# Recovery

Docs: <https://developer.whoop.com/docs/developing/user-data/recovery>

Recovery reflects how prepared the body is to perform. One recovery per cycle; it
references the night's `sleep_id`.

## Endpoints

| Method | Path | Scope |
|---|---|---|
| GET | `/v2/recovery` | `read:recovery` |
| GET | `/v2/cycle/{cycleId}/recovery` | `read:recovery` |

## Object

```json
{
  "cycle_id": 93845,
  "sleep_id": "ecfc6a15-4661-442f-a9a4-f160dd7afae8",
  "user_id": 10129,
  "created_at": "2022-04-24T11:25:44.774Z",
  "updated_at": "2022-04-24T14:25:44.774Z",
  "score_state": "SCORED",
  "score": {
    "user_calibrating": false,
    "recovery_score": 44,
    "resting_heart_rate": 64,
    "hrv_rmssd_milli": 31.813562,
    "spo2_percentage": 95.6875,
    "skin_temp_celsius": 33.7
  }
}
```

| Field | Type | Notes |
|---|---|---|
| `cycle_id` | integer | Links to the cycle |
| `sleep_id` | uuid | The sleep this recovery is based on |
| `score.user_calibrating` | boolean | True during the first ~4 days; scores less reliable |
| `score.recovery_score` | number | **0–100 %**. Zones: green ≥ 67, yellow 34–66, red < 34 |
| `score.resting_heart_rate` | integer | RHR (bpm) |
| `score.hrv_rmssd_milli` | number | HRV RMSSD in **milliseconds** |
| `score.spo2_percentage` | number | Blood oxygen % (WHOOP 4.0+) |
| `score.skin_temp_celsius` | number | Skin temperature (°C, WHOOP 4.0+) |

## App mapping

- `Recovery score %` ← `score.recovery_score`
- `Resting heart rate (bpm)` ← `score.resting_heart_rate`
- `Heart rate variability (ms)` ← `score.hrv_rmssd_milli`
- `Blood oxygen %` ← `score.spo2_percentage`
- `Skin temp (celsius)` ← `score.skin_temp_celsius`
- Attach to a day by matching `cycle_id` to the cycle; show a "calibrating" note when
  `user_calibrating` is true.
