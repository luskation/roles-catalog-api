## Summary

<!-- What does this PR change and why? 2–3 sentences. -->

## Related issue

Closes #

## Type of change

- [ ] `feat` — new feature
- [ ] `fix` — bug fix
- [ ] `refactor` — no behavior change
- [ ] `test` — tests only
- [ ] `docs` — documentation only
- [ ] `chore` / `build` / `ci` — tooling, dependencies, pipeline

## Business rules

<!-- Which rules does this PR implement or affect? Remove the ones that don't apply. -->

- [ ] RN-01 — Create location
- [ ] RN-02 — Public read
- [ ] RN-03 — Duplicate detection
- [ ] RN-04 — Update location
- [ ] RN-05 — Daily edit limit
- [ ] RN-06 — Delete location
- [ ] RN-07 — Weather forecast
- [ ] None (infrastructure / tooling)

## Changes

<!-- Objective list of what was done. -->

-

## How to test

<!-- Exact steps a reviewer can follow on a clean checkout. -->

```bash
npm ci
npm run start:dev
```

```bash
curl -i -X POST http://localhost:3000/v1/locations \
  -H "Content-Type: application/json" \
  -d '{}'
```

**Expected result:**

## Evidence

<!-- Command output, response bodies, test results or Swagger screenshots. -->

<details>
<summary>Output</summary>

```text

```

</details>

## API contract

- [ ] No contract change
- [ ] Contract changed — `openapi.json` regenerated and diff reviewed
- [ ] Breaking change — describe below

## Risks and breaking changes

<!-- What could go wrong? Any migration, index or config change? Write "None" if not applicable. -->

## Checklist

- [ ] Commits follow Conventional Commits and are atomic
- [ ] Branch rebased on the latest `main`
- [ ] `npm run lint` passes
- [ ] `npm run typecheck` passes
- [ ] `npm test` and `npm run test:e2e` pass
- [ ] Coverage ≥ 80% (`npm run test:cov`)
- [ ] `npm run openapi:check` passes
- [ ] README (pt-BR and en) updated if setup, configuration or contract changed
- [ ] `docs/errors.md` updated if a new business error was added
- [ ] `.env.example` updated if a new variable was added
- [ ] No secrets, credentials or personal data in code, logs or fixtures

## Notes for reviewer

<!-- Anything that deserves special attention, trade-offs made, or follow-ups. -->
