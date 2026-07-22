# Workout

Docs: <https://developer.whoop.com/docs/developing/user-data/workout>

A workout activity with strain, heart-rate, energy, distance and HR-zone breakdown.

## Endpoints

| Method | Path | Scope |
|---|---|---|
| GET | `/v2/activity/workout` | `read:workout` |
| GET | `/v2/activity/workout/{workoutId}` | `read:workout` |

`workoutId` is a **UUID** in v2. Sport is given by `sport_name` (v2) instead of the
numeric `sport_id` used in v1.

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
  "sport_name": "running",
  "score_state": "SCORED",
  "score": {
    "strain": 8.2463,
    "average_heart_rate": 123,
    "max_heart_rate": 146,
    "kilojoule": 1569.34,
    "percent_recorded": 100,
    "distance_meter": 1772.77,
    "altitude_gain_meter": 46.64,
    "altitude_change_meter": -0.79,
    "zone_duration": {
      "zone_zero_milli": 13458,
      "zone_one_milli": 389370,
      "zone_two_milli": 388369,
      "zone_three_milli": 71424,
      "zone_four_milli": 0,
      "zone_five_milli": 0
    }
  }
}
```

| Field | Type | Notes |
|---|---|---|
| `sport_name` | string | Activity name, e.g. `running`, `weightlifting` |
| `score.strain` | number | Activity strain, 0–21 |
| `score.average_heart_rate` / `max_heart_rate` | int | bpm |
| `score.kilojoule` | number | Energy (kJ). kcal = kJ ÷ 4.184 |
| `score.percent_recorded` | number | % of the workout WHOOP captured |
| `score.distance_meter` | number | Distance (GPS activities) |
| `score.altitude_gain_meter` / `altitude_change_meter` | number | Elevation |
| `score.zone_duration.zone_*_milli` | int (ms) | Time in HR zones 0–5 |

HR zone % = `zone_n_milli / Σ(zone_zero..five) × 100`.

## App mapping

- `Activity name` ← `sport_name`
- `Activity Strain` ← `score.strain`
- `Energy burned (cal)` ← `round(score.kilojoule / 4.184)`
- `Average HR (bpm)` / `Max HR (bpm)` ← respective fields
- `HR Zone 1..5 %` ← `zone_one..zone_five` ÷ total × 100
- `Distance (meters)` / `Altitude gain (meters)` / `Altitude change (meters)` ← respective
- `Duration (min)` = (`end` − `start`) ÷ 60000
- `Percent recorded %` ← `score.percent_recorded`
- Attach to a day via local date of `start`.
