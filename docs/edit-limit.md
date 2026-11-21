# Daily edit limit (RN-05)

A location can be edited **at most once per calendar day**. A second edit on the same day is rejected with `409 Conflict`:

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

`nextEditAllowedAt` is the instant, in UTC, when the next edit is accepted.

## Time zone

**The day is the calendar day in `America/Sao_Paulo`**, whatever the time zone of the client or the server.

- **Why São Paulo.** The catalog is for places in Brazil and its users are there. With UTC, the day would turn at 21:00 local time, so an edit at 20:00 and another at 22:00 would both pass. A per-client time zone would let anyone choose the zone that unblocks the edit.
- **Storage stays in UTC.** `lastEditedAt`, `updatedAt` and `nextEditAllowedAt` are UTC instants, in the database and in the API. The time zone is used only to find where the São Paulo day starts.
- **No fixed offset.** The start of the day comes from the IANA time zone database (via `Intl`), not from a hard-coded `-03:00`. São Paulo has had no daylight saving time since 2019, but if it comes back, the rule follows it without code changes.

## What counts as an edit

- A `PATCH` that changes at least one field. The first edit can happen on the same day the location was created: creating it is not an edit.
- A `PATCH` that **changes nothing** (e.g. the same name with extra spaces) answers `200`, is **not** counted and is accepted even on a blocked day.
- The checks run in this order: body validation (`400`), `If-Match` (`428`/`412`), category × environment (`422`), daily limit (`409`), duplicate check (`409`). A request with a stale `ETag` gets `412` even on a blocked day.

## Examples

All times in São Paulo (UTC-3).

| Last edit   | Attempt                | Result                                               |
| ----------- | ---------------------- | ---------------------------------------------------- |
| never       | any time               | `200`                                                |
| 20/11 09:00 | 20/11 18:00            | `409`, `nextEditAllowedAt` = 21/11 00:00 (03:00 UTC) |
| 20/11 20:00 | 20/11 22:00            | `409`: same day in São Paulo, though not in UTC      |
| 20/11 23:00 | 20/11 23:59:59         | `409`                                                |
| 20/11 23:00 | 21/11 00:00            | `200`                                                |
| 20/11 09:00 | 20/11 18:00, no change | `200`, not counted                                   |
