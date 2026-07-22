# Sleep

Docs: <https://developer.whoop.com/docs/developing/user-data/sleep>

A sleep activity (night sleep or nap) with stage breakdown and sleep-need.

## Endpoints

| Method | Path | Scope |
|---|---|---|
| GET | `/v2/activity/sleep` | `read:sleep` |
| GET | `/v2/activity/sleep/{sleepId}` | `read:sleep` |

`sleepId` is a **UUID** in v2.

## Object

```json
{
  "id": "ecfc6a15-4661-442f-a9a4-f160dd7afae8",
  "user_id": 10129,
  "created_at": "2022-04-24T11:25:44.774Z",
  "updated_at": "2022-04-24T14:25:44.774Z",
  "start": "2022-04-24T02:25:44.774Z",
  "end": "2022-04-24T10:25:44.774Z",
  "timezone_offset": "-05:00",
  "nap": false,
  "score_state": "SCORED",
  "score": {
    "stage_summary": {
      "total_in_bed_time_milli": 30272735,
      "total_awake_time_milli": 1403507,
      "total_no_data_time_milli": 0,
      "total_light_sleep_time_milli": 14905851,
      "total_slow_wave_sleep_time_milli": 6630370,
      "total_rem_sleep_time_milli": 5879573,
      "sleep_cycle_count": 3,
      "disturbance_count": 12
    },
    "sleep_needed": {
      "baseline_milli": 27395716,
      "need_from_sleep_debt_milli": 352230,
      "need_from_recent_strain_milli": 208595,
      "need_from_recent_nap_milli": -12312
    },
    "respiratory_rate": 16.11,
    "sleep_performance_percentage": 98,
    "sleep_consistency_percentage": 90,
    "sleep_efficiency_percentage": 91.69
  }
}
```

| Field | Type | Notes |
|---|---|---|
| `nap` | boolean | True if this is a nap |
| `stage_summary.total_in_bed_time_milli` | int (ms) | Total time in bed |
| `total_awake_time_milli` | int (ms) | Awake |
| `total_no_data_time_milli` | int (ms) | No data (device off-wrist etc.) |
| `total_light_sleep_time_milli` | int (ms) | Light sleep |
| `total_slow_wave_sleep_time_milli` | int (ms) | Deep (SWS) |
| `total_rem_sleep_time_milli` | int (ms) | REM |
| `sleep_cycle_count` | int | Number of sleep cycles |
| `disturbance_count` | int | Disturbances |
| `sleep_needed.baseline_milli` | int (ms) | Baseline need |
| `need_from_sleep_debt_milli` | int (ms) | Extra need from accrued debt |
| `need_from_recent_strain_milli` | int (ms) | Extra need from recent strain |
| `need_from_recent_nap_milli` | int (ms) | Reduction credited from naps (can be negative) |
| `respiratory_rate` | number | Breaths per minute |
| `sleep_performance_percentage` | number | % of sleep need met (0–100) |
| `sleep_consistency_percentage` | number | Bed/wake time consistency (0–100) |
| `sleep_efficiency_percentage` | number | Asleep ÷ in-bed (0–100) |

Convert ms→min: `min = round(ms / 60000)`. Asleep = light + deep + rem.
Total sleep need = sum of the four `sleep_needed.*` values.

## App mapping

- `Sleep performance %` ← `sleep_performance_percentage`
- `Sleep efficiency %` / `Sleep consistency %` ← respective fields
- `Respiratory rate (rpm)` ← `respiratory_rate`
- `Light / Deep (SWS) / REM / Awake duration (min)` ← stage ms ÷ 60000
- `Asleep duration (min)` = light + deep + rem
- `In bed duration (min)` ← `total_in_bed_time_milli`
- `Sleep need (min)` = Σ `sleep_needed.*`; `Sleep debt (min)` ← `need_from_sleep_debt_milli`
- `Sleep cycles` / `Disturbances` ← `sleep_cycle_count` / `disturbance_count`
- Match the night's sleep to a day via `recovery.sleep_id`, else by local date of `end`.
