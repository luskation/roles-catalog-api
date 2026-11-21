# Duplicate detection (RN-03)

A new location is rejected with `409 Conflict` when the catalog already has a location that is:

1. of the **same category**;
2. within **`DUPLICATE_RADIUS_METERS`** (100 m by default), inclusive; and
3. with a **similar name**, as defined below.

The rule is deterministic: the same inputs always give the same answer.

## Distance

- MongoDB finds the candidates with `$nearSphere` on the `{ category: 1, location: '2dsphere' }` index. The query uses the radius plus a 1 m margin, so a location at exactly the radius always reaches the domain.
- The domain then computes the distance with the haversine formula, on the same Earth radius MongoDB uses (6,378,100 m), and **rounds it to 0.1 m**. That rounded value decides whether the location is inside the radius and is the `distanceMeters` in the response. So `100.04 m` counts as `100.0 m` (a duplicate) and `100.1 m` does not.
- When several candidates match, the nearest one is reported.

## Similar name

Both names go through the same steps, using the category of the new location.

### 1. Normalize

Lowercase, no accents, punctuation and symbols turned into spaces, repeated spaces collapsed. This is the same normalization used by the name search (`q`).

`"Pico-do-Jaraguá!"` → `pico do jaragua`

### 2. Keep only the identifying words

Remove:

- the **stopwords** `de`, `da`, `do`, `das`, `dos`, `e`;
- the **generic words of the category**, because they do not tell one place from another:

| Category           | Generic words             |
| ------------------ | ------------------------- |
| `trail`            | trilha                    |
| `waterfall`        | cachoeira, cascata, salto |
| `peak`             | pico, morro, monte        |
| `camp_site`        | camping, acampamento      |
| `viewpoint`        | mirante                   |
| `beach`            | praia                     |
| `nature_reserve`   | parque estadual, reserva  |
| `lake`             | lagoa, lago, represa      |
| `park`             | parque                    |
| `botanical_garden` | jardim botanico           |

Generic words are removed only for their own category: in `Mirante do Parque` (a `viewpoint`), `parque` is part of the name.

**Fallback.** If nothing is left (e.g. a park named just `Parque`), the name without stopwords is used instead. If that is also empty, the whole normalized name is used. This keeps two names made only of generic words from being equal just because both became empty.

### 3. Compare

The names are similar if **any** of these holds for the identifying words:

1. **Equal**, in the same order.
2. **Same words in any order.**
3. **Levenshtein similarity ≥ 0.85**, where similarity = `1 − distance / length of the longer text` (counted in characters). This catches typos: names with 7 or more letters accept one edit.

## Examples

All examples are checked by the unit tests in `src/locations/domain/duplicate-detection.spec.ts`.

| Category           | New name             | Existing name                | Identifying words             | Result                 |
| ------------------ | -------------------- | ---------------------------- | ----------------------------- | ---------------------- |
| `park`             | Parque do Ibirapuera | Parque Ibirapuera            | `ibirapuera` × `ibirapuera`   | ✅ similar (equal)     |
| `park`             | Ibirapuera           | Parque Ibirapuera            | `ibirapuera` × `ibirapuera`   | ✅ similar (equal)     |
| `peak`             | Morro do Jaraguá     | Pico do Jaraguá              | `jaragua` × `jaragua`         | ✅ similar (equal)     |
| `botanical_garden` | São Paulo            | Jardim Botânico de São Paulo | `sao paulo` × `sao paulo`     | ✅ similar (equal)     |
| `park`             | Parque Lobos Villa   | Parque Villa Lobos           | `lobos villa` × `villa lobos` | ✅ similar (any order) |
| `park`             | Parque Ibirapuerra   | Parque Ibirapuera            | 1 edit in 11 → 0.91           | ✅ similar (typo)      |
| `park`             | Parque Vila Lobos    | Parque Villa-Lobos           | 1 edit in 11 → 0.91           | ✅ similar (typo)      |
| `park`             | Parque Jacaraí       | Parque Jacareí               | 1 edit in 7 → 0.86            | ✅ similar (typo)      |
| `park`             | Parque               | Parque                       | fallback: `parque` × `parque` | ✅ similar (equal)     |
| `park`             | Parque Aurore        | Parque Aurora                | 1 edit in 6 → 0.83            | ❌ not similar         |
| `park`             | Parque do Cordeiro   | Parque do Carmo              | 5 edits in 8 → 0.38           | ❌ not similar         |
| `park`             | Parque Villa-Lobos   | Parque Ibirapuera            | 10 edits in 11 → 0.09         | ❌ not similar         |
| `viewpoint`        | Mirante da Praça     | Mirante do Parque            | `praca` × `parque` → 0.33     | ❌ not similar         |
| `beach`            | Praia do Forte       | Praia                        | `forte` × fallback `praia`    | ❌ not similar         |

Short names are the trade-off of a fixed threshold: with 6 letters or fewer, a single typo already drops below 0.85, so `Aurora` and `Aurore` are kept as different places. Raising false positives (blocking a real, different place) was judged worse than letting an occasional short-name typo through.

## Concurrency

"Check, then save" runs inside an **in-memory lock per category**. Two identical requests at the same time are serialized: the first one is saved, the second one sees it and gets `409`. Different categories do not wait for each other.

**Limitation:** the lock lives in the API process. With more than one instance, a distributed lock (or a unique constraint on a derived key) would be needed. Running multiple instances is out of scope.

## Failure handling

The check **fails closed**: if looking for candidates fails (e.g. the database is unreachable), the request is rejected with a generic `500` and nothing is saved. A duplicate is never let through because the check could not run.

## Response

```json
{
  "type": "https://github.com/luskation/roles-catalog-api/blob/main/docs/errors.md#duplicate-location",
  "title": "Duplicate location",
  "status": 409,
  "detail": "A similar location of the same category already exists 40 m away.",
  "conflictingLocationId": "9a7c1d2e-4b5f-4c3a-8d6e-7f8a9b0c1d2e",
  "distanceMeters": 40,
  "instance": "3f2b8c1e-9d4a-4c6b-8e2f-1a2b3c4d5e6f"
}
```

`conflictingLocationId` is the existing location, so the client can open it with `GET /v1/locations/{id}`.
