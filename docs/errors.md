# Error catalog

Every error response is `application/problem+json` ([RFC 9457](https://www.rfc-editor.org/rfc/rfc9457)) with `type`, `title`, `status`, `detail` and `instance` (the request id, also sent in `X-Request-Id`).

Business errors have their own `type`, which points to a section of this page:

```text
https://github.com/luskation/roles-catalog-api/blob/main/docs/errors.md#<code>
```

Generic errors (malformed JSON, request validation, `404`, `405`, `412`, `413`, `415`, `428`, `429`, Open-Meteo failures and `500`) use `type: "about:blank"`, so their meaning is the HTTP status itself, and they are not listed here. Request validation errors (`400`) also carry an `errors` array, with one `{ pointer | parameter, detail }` item per invalid field.

| Code                                                            | Status | Rule  |
| --------------------------------------------------------------- | ------ | ----- |
| [`invalid-location-name`](#invalid-location-name)               | 400    | RN-01 |
| [`invalid-location-description`](#invalid-location-description) | 400    | RN-01 |
| [`invalid-coordinates`](#invalid-coordinates)                   | 400    | RN-01 |
| [`incompatible-environment`](#incompatible-environment)         | 422    | RN-01 |
| [`duplicate-location`](#duplicate-location)                     | 409    | RN-03 |
| [`daily-edit-limit-reached`](#daily-edit-limit-reached)         | 409    | RN-05 |

## invalid-location-name

`400 Bad Request`. The name has fewer than 3 or more than 100 characters after trimming and collapsing spaces.

Request validation rejects these names first, with a generic `400`. This error is the domain's own check, so it only shows up if a value gets past that first barrier.

| Extension | Type     | Description      |
| --------- | -------- | ---------------- |
| `field`   | `string` | Always `"name"`. |

```json
{
  "type": "https://github.com/luskation/roles-catalog-api/blob/main/docs/errors.md#invalid-location-name",
  "title": "Invalid location name",
  "status": 400,
  "detail": "name must have between 3 and 100 characters.",
  "instance": "e5c24fff-63f2-4997-9956-e177ad7ee01f",
  "field": "name"
}
```

## invalid-location-description

`400 Bad Request`. The description has fewer than 10 or more than 280 characters after trimming. As with the name, request validation usually rejects it first.

| Extension | Type     | Description             |
| --------- | -------- | ----------------------- |
| `field`   | `string` | Always `"description"`. |

```json
{
  "type": "https://github.com/luskation/roles-catalog-api/blob/main/docs/errors.md#invalid-location-description",
  "title": "Invalid location description",
  "status": 400,
  "detail": "description must have between 10 and 280 characters.",
  "instance": "e5c24fff-63f2-4997-9956-e177ad7ee01f",
  "field": "description"
}
```

## invalid-coordinates

`400 Bad Request`. `lat` is outside [-90, 90] or `lon` is outside [-180, 180], or one of them is not a finite number. As with the name, request validation usually rejects it first.

| Extension | Type     | Description         |
| --------- | -------- | ------------------- |
| `field`   | `string` | `"lat"` or `"lon"`. |

```json
{
  "type": "https://github.com/luskation/roles-catalog-api/blob/main/docs/errors.md#invalid-coordinates",
  "title": "Invalid coordinates",
  "status": 400,
  "detail": "lat must be a finite number between -90 and 90.",
  "instance": "e5c24fff-63f2-4997-9956-e177ad7ee01f",
  "field": "lat"
}
```

## incompatible-environment

`422 Unprocessable Content`. The request is well formed, but the category does not allow that environment. Returned on create, and on update when the change leaves an incompatible pair.

| Category                                       | Allowed environments |
| ---------------------------------------------- | -------------------- |
| `trail`, `waterfall`, `peak`, `camp_site`      | `nature`             |
| `viewpoint`, `beach`, `nature_reserve`, `lake` | `nature` or `urban`  |
| `park`, `botanical_garden`                     | `urban`              |

| Extension             | Type       | Description                             |
| --------------------- | ---------- | --------------------------------------- |
| `category`            | `string`   | The category sent (or the current one). |
| `environment`         | `string`   | The environment that was rejected.      |
| `allowedEnvironments` | `string[]` | The environments this category accepts. |

```json
{
  "type": "https://github.com/luskation/roles-catalog-api/blob/main/docs/errors.md#incompatible-environment",
  "title": "Incompatible environment",
  "status": 422,
  "detail": "A trail must be in a nature environment, not urban.",
  "instance": "e5c24fff-63f2-4997-9956-e177ad7ee01f",
  "category": "trail",
  "environment": "urban",
  "allowedEnvironments": ["nature"]
}
```

## duplicate-location

`409 Conflict`. A location of the same category, with a similar name, already exists within `DUPLICATE_RADIUS_METERS` (100 m by default). Returned on create, and on update when the name, category or coordinates change. The full rule is in [duplicate-detection.md](duplicate-detection.md).

| Extension               | Type     | Description                                         |
| ----------------------- | -------- | --------------------------------------------------- |
| `conflictingLocationId` | `string` | Id of the existing location (the nearest, if many). |
| `distanceMeters`        | `number` | Distance to it, rounded to 0.1 m.                   |

```json
{
  "type": "https://github.com/luskation/roles-catalog-api/blob/main/docs/errors.md#duplicate-location",
  "title": "Duplicate location",
  "status": 409,
  "detail": "A similar location of the same category already exists 40 m away.",
  "instance": "e5c24fff-63f2-4997-9956-e177ad7ee01f",
  "conflictingLocationId": "9a7c1d2e-4b5f-4c3a-8d6e-7f8a9b0c1d2e",
  "distanceMeters": 40
}
```

## daily-edit-limit-reached

`409 Conflict`. The location was already edited today, in the `America/Sao_Paulo` time zone. An update that changes nothing does not count toward the limit. The full rule is in [edit-limit.md](edit-limit.md).

| Extension           | Type     | Description                                              |
| ------------------- | -------- | -------------------------------------------------------- |
| `nextEditAllowedAt` | `string` | ISO 8601 instant, in UTC, when the next edit is allowed. |

```json
{
  "type": "https://github.com/luskation/roles-catalog-api/blob/main/docs/errors.md#daily-edit-limit-reached",
  "title": "Daily edit limit reached",
  "status": 409,
  "detail": "Location 6f251da4-9c02-4d60-809d-db891c362cef was already edited today (America/Sao_Paulo). The next edit is allowed at 2026-11-21T03:00:00.000Z.",
  "instance": "e5c24fff-63f2-4997-9956-e177ad7ee01f",
  "nextEditAllowedAt": "2026-11-21T03:00:00.000Z"
}
```
