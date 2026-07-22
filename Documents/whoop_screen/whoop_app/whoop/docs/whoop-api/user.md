# User

Docs: <https://developer.whoop.com/docs/developing/user-data/user>

## Endpoints

| Method | Path | Scope | Description |
|---|---|---|---|
| GET | `/v1/user/profile/basic` | `read:profile` | Basic profile |
| GET | `/v1/user/measurement/body` | `read:body_measurement` | Body measurements |

## `GET /v1/user/profile/basic`

```json
{
  "user_id": 10129,
  "email": "jsmith123@whoop.com",
  "first_name": "John",
  "last_name": "Smith"
}
```

| Field | Type | Notes |
|---|---|---|
| `user_id` | integer | WHOOP user id |
| `email` | string | Account email |
| `first_name` | string | |
| `last_name` | string | |

## `GET /v1/user/measurement/body`

```json
{
  "height_meter": 1.8288,
  "weight_kilogram": 90.7185,
  "max_heart_rate": 200
}
```

| Field | Type | Notes |
|---|---|---|
| `height_meter` | number | Height in meters |
| `weight_kilogram` | number | Weight in kilograms |
| `max_heart_rate` | integer | WHOOP-estimated max HR (bpm) |

## App mapping

- Header name/avatar ← `first_name` + `last_name` (served at `/api/whoop/profile`).
- Body stats (height, weight, max HR) available for profile/settings displays.
