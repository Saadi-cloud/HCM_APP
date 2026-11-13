# Attendance office location — mobile integration

Mobile app: DWP HCM.

The phone loads each employee's allowed punch sites from payroll, then uses GPS + Haversine to decide whether Check In / Check Out is allowed. Multiple sites per employee are supported. Each site has its own radius.

## API

```
GET /api/HrEmpLocationAccess/GetEmployeeAllowedLocations/{employeeId}
Authorization: Bearer {token}
```

Example: `/api/HrEmpLocationAccess/GetEmployeeAllowedLocations/488`

```json
[
  {
    "locationId": 1,
    "locationName": "Head office",
    "latitude": 31.5368558,
    "longitude": 74.3497706,
    "radiusMeters": 150,
    "isDefaultLocation": true
  },
  {
    "locationId": 61,
    "locationName": "DWP Group - Galib Road",
    "latitude": 31.5368558,
    "longitude": 74.3497706,
    "radiusMeters": 150,
    "isDefaultLocation": false
  }
]
```

The app reads `locationId`, `locationName`, `latitude`, `longitude`, `radiusMeters`. Rows without valid coordinates or with `radiusMeters <= 0` are ignored. Punch is allowed when the phone is inside **any** returned site (`distance <= radiusMeters`).

## What the phone sends on punch

The mobile app posts only to `SaveHrAttPunchRaw`. It does not call `SaveHrAttDaily` / `UpdateHrAttDaily`. `TRG_HR_ATT_PUNCH_RAW_PROCESS` must create or update `HR_ATT_DAILY`.

`POST /api/HrAttPunchRaw/SaveHrAttPunchRaw` stores the **phone** position:

| Field | Meaning |
|---|---|
| latitude | GPS latitude at Check In / Check Out |
| longitude | GPS longitude at that moment |
| puncH_DATETIME | Phone time converted to Pakistan time (UTC+5), no offset |
| puncH_TYPE | `IN` or `OUT` |
| source | `MOBILE` |

## Server validation (still required)

Client geofencing is not production security. On `SaveHrAttPunchRaw`, before insert, the server should:

1. Load this employee's allowed locations.
2. Reject if none are assigned.
3. Reject null / out-of-range / `0,0` coordinates.
4. Allow only if distance to at least one site is `<= radiusMeters`.
5. Store the phone coordinates as sent.
6. Prefer database Pakistan time for the official punch clock.

Suggested error text: `You are outside your assigned office.`

## Distance formula

```
R = 6371008.8
dLat = radians(lat2 - lat1)
dLng = radians(lng2 - lng1)
a = sin(dLat/2)^2 + cos(radians(lat1)) * cos(radians(lat2)) * sin(dLng/2)^2
meters = 2 * R * atan2(sqrt(a), sqrt(1-a))
```
