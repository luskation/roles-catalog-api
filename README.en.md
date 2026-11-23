[🇧🇷 Português](README.md) | 🇺🇸 English

# Rolês API

[![CI](https://github.com/luskation/roles-catalog-api/actions/workflows/ci.yaml/badge.svg)](https://github.com/luskation/roles-catalog-api/actions/workflows/ci.yaml)

REST API for a catalog of nature-oriented places, from hiking trails to the neighborhood park.

## Contents

- [Project status](#project-status)
- [Stack](#stack)
- [Prerequisites](#prerequisites)
- [Installing Node.js](#installing-nodejs)
- [MongoDB](#mongodb)
- [Configuration](#configuration)
- [Running](#running)
- [Docker (optional)](#docker-optional)
- [API documentation](#api-documentation)
- [Tests and quality](#tests-and-quality)
- [Architecture](#architecture)
- [Troubleshooting](#troubleshooting)

## Project status

| Rule  | Description                   | Status         |
| ----- | ----------------------------- | -------------- |
| RN-01 | Create a location             | ✅ implemented |
| RN-02 | Public reads (list and get)   | ✅ implemented |
| RN-03 | Reject duplicate locations    | ✅ implemented |
| RN-04 | Update a location             | ✅ implemented |
| RN-05 | Limit of one edit per day     | ✅ implemented |
| RN-06 | Delete a location             | ✅ implemented |
| RN-07 | Weather forecast (Open-Meteo) | ✅ implemented |

The API currently exposes `POST /v1/locations`, `GET /v1/locations`, `GET /v1/locations/:id`, `PATCH /v1/locations/:id`, `DELETE /v1/locations/:id` and `GET /v1/locations/:id/forecast`.

## Stack

| Layer      | Technology                                                  |
| ---------- | ----------------------------------------------------------- |
| Runtime    | Node.js 24 (LTS)                                            |
| Framework  | NestJS 11.2.11 (Express)                                    |
| Language   | TypeScript 6.0.3 (`strict`)                                 |
| Database   | MongoDB, with the official `mongodb` driver 7.9.0 (no ODM)  |
| Validation | Zod 4.6.7 (via `nestjs-zod`)                                |
| Tests      | Jest 30.5.2, Supertest, `mongodb-memory-server`, msw 2.15.0 |

## Prerequisites

| Tool                                 | Version                                    | Notes                                        |
| ------------------------------------ | ------------------------------------------ | -------------------------------------------- |
| [Git](https://git-scm.com/downloads) | any recent version                         | to clone the repository                      |
| Node.js                              | **24.x**                                   | see [Installing Node.js](#installing-nodejs) |
| npm                                  | the one bundled with Node 24               |                                              |
| MongoDB                              | 9.0 locally **or** a MongoDB Atlas cluster | see [MongoDB](#mongodb)                      |

The Node version is enforced. `.nvmrc` pins version 24, `package.json` declares `"engines": { "node": ">=24.0.0 <25.0.0" }` and `.npmrc` sets `engine-strict=true`. With any other version, `npm ci` stops with an `EBADENGINE` error before installing anything.

Clone the repository and enter the folder (same in Bash and PowerShell):

```bash
git clone https://github.com/luskation/roles-catalog-api.git
cd roles-catalog-api
```

## Installing Node.js

The recommended way is [fnm](https://github.com/Schniz/fnm) (Fast Node Manager): it reads the project's `.nvmrc` and installs the right version.

<details>
<summary><strong>Linux</strong></summary>

The install script needs `curl` and `unzip`. On Ubuntu/Debian:

```bash
sudo apt-get install -y curl unzip
curl -fsSL https://fnm.vercel.app/install | bash
```

The script adds the fnm setup to `~/.bashrc` (or `~/.zshrc`). **Close and reopen the terminal** to load it.

</details>

<details>
<summary><strong>macOS</strong></summary>

With [Homebrew](https://brew.sh/):

```bash
brew install fnm
```

Add this line to the end of `~/.zshrc` (the default macOS shell) and open a new terminal:

```bash
eval "$(fnm env --use-on-cd --shell zsh)"
```

If you use Bash, use `eval "$(fnm env --use-on-cd --shell bash)"` in `~/.bashrc` instead.

</details>

<details>
<summary><strong>Windows (PowerShell)</strong></summary>

1. Allow script execution for your user. Without it, PowerShell refuses the fnm profile and `npm` itself (which runs as `npm.ps1` in PowerShell). No administrator rights needed:

   ```powershell
   Set-ExecutionPolicy -ExecutionPolicy RemoteSigned -Scope CurrentUser
   ```

2. Install fnm:

   ```powershell
   winget install Schniz.fnm
   ```

3. Close and reopen PowerShell. Create the profile file if it does not exist yet, and open it for editing:

   ```powershell
   if (-not (Test-Path $profile)) { New-Item $profile -Force }
   Invoke-Item $profile
   ```

4. Add this line to the end of the profile, save it and open a new PowerShell:

   ```powershell
   fnm env --use-on-cd --shell powershell | Out-String | Invoke-Expression
   ```

</details>

With fnm set up, inside the project folder (same in Bash and PowerShell):

```bash
fnm install
fnm use
node -v
```

`fnm install` and `fnm use` without arguments read the version from `.nvmrc`. `node -v` should print `v24.x.x`. With `--use-on-cd`, fnm switches versions automatically whenever you enter the folder.

**Alternative without fnm:** download the official installer from [nodejs.org/en/download](https://nodejs.org/en/download). The page highlights the newest LTS release; pick **v24** from the version list. Then check with `node -v`.

## MongoDB

### Local (main path)

Instructions from the [official MongoDB 9.0 Community documentation](https://www.mongodb.com/docs/manual/administration/install-community/).

<details>
<summary><strong>Linux (Ubuntu 22.04 / 24.04 and Debian 12)</strong></summary>

Source: [Install MongoDB Community on Linux](https://www.mongodb.com/docs/manual/administration/install-community-linux/).

1. Import the repository public key:

   ```bash
   sudo apt-get install -y gnupg curl
   curl -fsSL https://pgp.mongodb.com/server-9.asc | \
      sudo gpg -o /usr/share/keyrings/mongodb-server-9.gpg \
      --dearmor
   ```

2. Add the repository. Use **only the line** for your distribution:

   ```bash
   # Ubuntu 24.04 (Noble)
   echo "deb [ arch=amd64,arm64 signed-by=/usr/share/keyrings/mongodb-server-9.gpg ] https://repo.mongodb.org/apt/ubuntu noble/mongodb-org/9.0 multiverse" | sudo tee /etc/apt/sources.list.d/mongodb-org-9.0.list

   # Ubuntu 22.04 (Jammy)
   echo "deb [ arch=amd64,arm64 signed-by=/usr/share/keyrings/mongodb-server-9.gpg ] https://repo.mongodb.org/apt/ubuntu jammy/mongodb-org/9.0 multiverse" | sudo tee /etc/apt/sources.list.d/mongodb-org-9.0.list

   # Debian 12 (Bookworm)
   echo "deb [ signed-by=/usr/share/keyrings/mongodb-server-9.gpg ] https://repo.mongodb.org/apt/debian bookworm/mongodb-org/9.0 main" | sudo tee /etc/apt/sources.list.d/mongodb-org-9.0.list
   ```

3. Install and start the service. The `mongodb-org` package already includes `mongosh`:

   ```bash
   sudo apt-get update
   sudo apt-get install -y mongodb-org
   sudo systemctl start mongod
   sudo systemctl enable mongod
   systemctl status mongod
   ```

</details>

<details>
<summary><strong>macOS (Homebrew)</strong></summary>

Source: [Install MongoDB Community on macOS](https://www.mongodb.com/docs/manual/tutorial/install-mongodb-on-os-x/). Requires macOS 15 or newer.

```bash
xcode-select --install   # if you do not have the Command Line Tools yet
brew tap mongodb/brew
brew update
brew install mongodb-community@9.0
brew services start mongodb-community@9.0
brew services list
```

`brew services list` should show `mongodb-community` as `started`. `mongosh` is included.

</details>

<details>
<summary><strong>Windows (MSI installer)</strong></summary>

Source: [Install MongoDB Community on Windows](https://www.mongodb.com/docs/manual/tutorial/install-mongodb-on-windows/). Supports Windows 11 and Windows Server 2022 (x86_64).

1. In the [MongoDB Download Center](https://www.mongodb.com/try/download/community), choose version **9.0**, platform **Windows** and package **msi**. Download and run it.
2. In the wizard, choose **Complete** and keep **Install MongoD as a Service** checked (user _Network Service_, the default). MongoDB Compass is optional.
3. When it finishes, the `MongoDB` service is already running. If you need to start it manually, in an administrator PowerShell:

   ```powershell
   net start MongoDB
   ```

4. The MSI does **not** include `mongosh`. Download the installer from [MongoDB Shell Download](https://www.mongodb.com/try/download/shell) (platform _Windows 64-bit (10+) (MSI)_), install it and open a new PowerShell. Source: [Install mongosh](https://www.mongodb.com/docs/mongodb-shell/install/).

</details>

### MongoDB Atlas (alternative)

If you do not want to install MongoDB, use a free cluster on [MongoDB Atlas](https://www.mongodb.com/cloud/atlas/register):

1. Create an account and a **Free** cluster.
2. Create a _Database User_ with a username and password.
3. In **Database & Network Access → IP Access List**, click **Add IP Address** and then **Add Your Current IP Address**. Avoid `0.0.0.0/0`: it allows access from anywhere.
4. On the cluster, click **Connect → Drivers** and copy the connection string. It looks like this:

   ```text
   mongodb+srv://<db_username>:<db_password>@<cluster>.mongodb.net/?retryWrites=true&w=majority
   ```

5. Replace `<db_username>` and `<db_password>` with the credentials from step 2 and use the whole string as `MONGODB_URI` (see [Configuration](#configuration)). If the password has characters such as `@`, `:` or `/`, percent-encode them (e.g. `@` becomes `%40`).

Sources: [Connect via drivers](https://www.mongodb.com/docs/atlas/driver-connection/) and [IP Access List](https://www.mongodb.com/docs/atlas/security/ip-access-list/).

### Check the connection

Same in Bash and PowerShell:

```bash
mongosh --eval "db.runCommand({ ping: 1 })"
```

The expected answer is `{ ok: 1 }`. For Atlas, pass the connection string: `mongosh "<your connection string>" --eval "db.runCommand({ ping: 1 })"`.

## Configuration

Copy the example file:

```bash
cp .env.example .env              # Linux/macOS
```

```powershell
Copy-Item .env.example .env       # Windows (PowerShell)
```

The example values already work with a local MongoDB. For Atlas, change only `MONGODB_URI`.

| Variable                    | Required | Default                         | Description                                                                                                        |
| --------------------------- | -------- | ------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `PORT`                      | no       | `3000`                          | HTTP port of the API.                                                                                              |
| `LOG_LEVEL`                 | no       | `info`                          | Log level: `fatal`, `error`, `warn`, `info`, `debug`, `trace` or `silent`.                                         |
| `CORS_ORIGINS`              | no       | empty                           | Comma-separated origins allowed by CORS (e.g. `https://app.example.com`). Empty disables CORS.                     |
| `MONGODB_URI`               | **yes**  | —                               | Connection string, starting with `mongodb://` or `mongodb+srv://`. In `.env.example`: `mongodb://localhost:27017`. |
| `MONGODB_DB`                | **yes**  | —                               | Database name. In `.env.example`: `roles`.                                                                         |
| `OPEN_METEO_BASE_URL`       | no       | `https://api.open-meteo.com/v1` | Open-Meteo API URL, used by the forecast (RN-07).                                                                  |
| `WEATHER_CACHE_TTL_SECONDS` | no       | `3600`                          | Forecast cache lifetime, in seconds.                                                                               |
| `DUPLICATE_RADIUS_METERS`   | no       | `100`                           | Radius of the duplicate check (RN-03), in meters.                                                                  |

All variables are validated at boot: if any is missing or invalid, the API does not start and lists which ones (see [Troubleshooting](#troubleshooting)).

## Running

With MongoDB running and `.env` created (same in Bash and PowerShell):

```bash
npm ci
npm run start:dev
```

The API starts at **http://localhost:3000** (or the `PORT` you set) and restarts on every code change.

To run the production build:

```bash
npm run build
npm run start:prod
```

### Sample data

To start with a populated catalog:

```bash
npm run seed
```

It builds the project and adds 21 real Brazilian locations to the database in `.env`, covering all 10 categories and both environments: Parque Ibirapuera, Cataratas do Iguaçu, Pico da Bandeira, Baía do Sancho and others. Coordinates are approximate.

It can run any number of times: the seed goes through the same use cases as the API, and the duplicate rule (RN-03) rejects what is already there. On a second run every location shows as `Skipped ... already in the catalog`. If you rename or move a sample location, the seed may add it again, since it no longer looks like the original.

## Docker (optional)

An alternative path, for those who have Docker and want to run everything without installing Node.js or MongoDB. The main path is still the one in the sections above.

Requires Docker with Compose v2 (`docker compose version`). From the project root:

```bash
docker compose up --build
```

Two containers start:

| Service | What                                                                                              |
| ------- | ------------------------------------------------------------------------------------------------- |
| `api`   | The API at **http://localhost:3000**, with Swagger UI at http://localhost:3000/docs               |
| `mongo` | MongoDB 9.0, with no published port (only the API reaches it) and data in the `mongo-data` volume |

The API starts only after MongoDB answers, and its container turns `healthy` once the list endpoint answers. The configuration is in `compose.yaml`; your `.env` is **not** used, because its `MONGODB_URI` points to `localhost`, which inside the container is not MongoDB.

To load the [sample data](#sample-data), with the containers running:

```bash
docker compose exec api node dist/seed.js
```

To stop:

```bash
docker compose down      # keeps the data
docker compose down -v   # also deletes the MongoDB volume
```

If port 3000 is taken, change the left side of `'3000:3000'` in `compose.yaml` (e.g. `'3001:3000'`).

The API image is multi-stage: it compiles in one stage, installs only production dependencies in another and runs in a third, with no compiler, no npm and as the `node` user (not root). The container runs with a read-only file system and no Linux capabilities.

## API documentation

With the API running:

| What                       | Where                           |
| -------------------------- | ------------------------------- |
| Swagger UI                 | http://localhost:3000/docs      |
| OpenAPI spec (JSON)        | http://localhost:3000/docs-json |
| Spec versioned in the repo | [`openapi.json`](openapi.json)  |

`openapi.json` is generated from the code (`npm run openapi:generate`) and CI fails if it is out of date.

Every error uses the `application/problem+json` format ([RFC 9457](https://www.rfc-editor.org/rfc/rfc9457)). The `instance` field holds the same value as the `X-Request-Id` header.

### Example: create a location

**Bash**

```bash
curl -i -X POST http://localhost:3000/v1/locations \
  -H "Content-Type: application/json" \
  -d '{"name":"Parque Ibirapuera","description":"Parque urbano com lagos, museus e ciclovia.","category":"park","environment":"urban","coordinates":{"lat":-23.5874,"lon":-46.6576}}'
```

**PowerShell**

In PowerShell, `curl` is an alias for `Invoke-WebRequest`. Use `Invoke-RestMethod`:

```powershell
$body = @{
  name        = 'Parque Ibirapuera'
  description = 'Parque urbano com lagos, museus e ciclovia.'
  category    = 'park'
  environment = 'urban'
  coordinates = @{ lat = -23.5874; lon = -46.6576 }
} | ConvertTo-Json

Invoke-RestMethod -Method Post -Uri http://localhost:3000/v1/locations `
  -ContentType 'application/json' -Body $body | ConvertTo-Json
```

**Response `201 Created`** (main headers only):

```http
HTTP/1.1 201 Created
X-Request-Id: 3787e20b-a461-4b44-868d-da2558017c9d
Location: /v1/locations/2965c045-1b59-4e16-a13f-4f817c54b46a
Content-Type: application/json; charset=utf-8
```

```json
{
  "id": "2965c045-1b59-4e16-a13f-4f817c54b46a",
  "name": "Parque Ibirapuera",
  "description": "Parque urbano com lagos, museus e ciclovia.",
  "category": "park",
  "environment": "urban",
  "coordinates": { "lat": -23.5874, "lon": -46.6576 },
  "createdAt": "2026-11-20T00:08:52.430Z",
  "updatedAt": "2026-11-20T00:08:52.430Z",
  "lastEditedAt": null
}
```

### Example: list and search locations

The list is public and paginated (`page` starts at 1; `limit` defaults to 20, max 100), newest first. The `category`, `environment` and `q` filters combine; `q` matches part of the name, ignoring case, accents and punctuation.

**Bash**

```bash
curl -i "http://localhost:3000/v1/locations?environment=nature&q=jaragua&limit=10"
```

**PowerShell**

```powershell
Invoke-RestMethod -Uri 'http://localhost:3000/v1/locations?environment=nature&q=jaragua&limit=10' |
  ConvertTo-Json -Depth 5
```

**Response `200 OK`**:

```json
{
  "data": [
    {
      "id": "d6682706-f9cd-4b6f-b8b2-4c419c639554",
      "name": "Pico do Jaraguá",
      "description": "Ponto mais alto da cidade de São Paulo, com trilhas.",
      "category": "peak",
      "environment": "nature",
      "coordinates": { "lat": -23.4566, "lon": -46.7667 },
      "createdAt": "2026-11-20T17:06:07.845Z",
      "updatedAt": "2026-11-20T17:06:07.845Z",
      "lastEditedAt": null
    }
  ],
  "meta": { "page": 1, "limit": 10, "total": 1, "totalPages": 1 }
}
```

A page past the last one answers `200` with an empty `data`. Values out of range answer `400`.

### Example: get a location

Replace the id with the `id` returned on creation.

**Bash**

```bash
curl -i http://localhost:3000/v1/locations/573b18c9-e59d-4efa-8153-0f5cc13cbc56
```

**PowerShell**

`Invoke-WebRequest` (not `Invoke-RestMethod`) gives access to the headers:

```powershell
$res = Invoke-WebRequest -Uri http://localhost:3000/v1/locations/573b18c9-e59d-4efa-8153-0f5cc13cbc56
$res.Headers['ETag']
$res.Content
```

**Response `200 OK`** (main headers only):

```http
HTTP/1.1 200 OK
X-Request-Id: 5095c3ea-4a16-4b82-ad0c-067b89b31060
ETag: "1"
Content-Type: application/json; charset=utf-8
```

The body is the same as on creation. The `ETag` is the location's current version: updating and deleting require it in the `If-Match` header. An id that is not a UUID answers `400`, and a UUID that does not exist answers `404`.

### Example: update a location

Updates are partial: send only the fields that change. Every field except `id` can change, with the same rules as on creation. The `If-Match` header is required and carries the `ETag` from the last read; it guarantees nobody edited the location in the meantime. Replace the id with your location's.

**Bash**

```bash
curl -i -X PATCH http://localhost:3000/v1/locations/6f251da4-9c02-4d60-809d-db891c362cef \
  -H "Content-Type: application/json" \
  -H 'If-Match: "1"' \
  -d '{"description":"Parque urbano com lagos, museus, ciclovia e muita sombra."}'
```

**PowerShell**

```powershell
$body = @{ description = 'Parque urbano com lagos, museus, ciclovia e muita sombra.' } | ConvertTo-Json

$res = Invoke-WebRequest -Method Patch -Uri http://localhost:3000/v1/locations/6f251da4-9c02-4d60-809d-db891c362cef `
  -ContentType 'application/json' -Headers @{ 'If-Match' = '"1"' } -Body $body
$res.Headers['ETag']
$res.Content
```

**Response `200 OK`** (main headers only):

```http
HTTP/1.1 200 OK
ETag: "2"
Content-Type: application/json; charset=utf-8
```

```json
{
  "id": "6f251da4-9c02-4d60-809d-db891c362cef",
  "name": "Parque Ibirapuera",
  "description": "Parque urbano com lagos, museus, ciclovia e muita sombra.",
  "category": "park",
  "environment": "urban",
  "coordinates": { "lat": -23.5874, "lon": -46.6576 },
  "createdAt": "2026-11-21T15:15:10.081Z",
  "updatedAt": "2026-11-21T15:15:10.127Z",
  "lastEditedAt": "2026-11-21T15:15:10.127Z"
}
```

The `ETag` is now `"2"`: the next update must use it. Repeating the request above with `If-Match: "1"` answers `412`:

```json
{
  "type": "about:blank",
  "title": "Precondition Failed",
  "status": 412,
  "detail": "Location 6f251da4-9c02-4d60-809d-db891c362cef has changed since it was read. Get it again and retry with the new ETag.",
  "instance": "e5c24fff-63f2-4997-9956-e177ad7ee01f"
}
```

Other cases:

- without `If-Match`: `428`;
- empty body (`{}`): `400`;
- an update that changes nothing (e.g. the same name): `200` with the same `ETag`, not counted as an edit;
- when the name, category or coordinates change, the duplicate check runs again: `409` if it becomes a duplicate of another location;
- a second edit on the same day: `409` with `nextEditAllowedAt`, the instant (in UTC) when the next edit is accepted.

The limit is **one edit per day in the `America/Sao_Paulo` time zone**: the day turns at midnight in São Paulo (03:00 UTC), whatever the time zone of the client or the server. Dates stay in UTC in the database and in the API. The decision and the edge cases are in [`docs/edit-limit.md`](docs/edit-limit.md).

### Example: delete a location

The delete is physical (hard delete): the location leaves the database and its id answers `404` from then on. As with updates, the `If-Match` header is required and carries the `ETag` from the last read, so nobody deletes a location that changed in the meantime. There is no daily limit on deletes. After the update above, the `ETag` is `"2"`.

**Bash**

```bash
curl -i -X DELETE http://localhost:3000/v1/locations/6f251da4-9c02-4d60-809d-db891c362cef \
  -H 'If-Match: "2"'
```

**PowerShell**

```powershell
Invoke-WebRequest -Method Delete -Uri http://localhost:3000/v1/locations/6f251da4-9c02-4d60-809d-db891c362cef `
  -Headers @{ 'If-Match' = '"2"' }
```

**Response `204 No Content`**, with no body.

Other cases:

- without `If-Match`: `428`;
- stale `If-Match` (the location was edited after the read): `412`, and the location stays;
- unknown id (or already deleted): `404`.

### Example: weather forecast for a location

The forecast comes from [Open-Meteo](https://open-meteo.com/) and covers the next 7 days: max and min temperature, precipitation, sunrise and sunset. Dates and times are in the location's time zone (the `timezone` field), without offset. Replace the id with the one of an existing location (a deleted location answers `404`).

**Bash**

```bash
curl -i http://localhost:3000/v1/locations/6f251da4-9c02-4d60-809d-db891c362cef/forecast
```

**PowerShell**

```powershell
Invoke-RestMethod -Uri http://localhost:3000/v1/locations/6f251da4-9c02-4d60-809d-db891c362cef/forecast | ConvertTo-Json -Depth 5
```

**Response `200 OK`** (excerpt: 2 of the 7 days):

```json
{
  "locationId": "6f251da4-9c02-4d60-809d-db891c362cef",
  "timezone": "America/Sao_Paulo",
  "utcOffsetSeconds": -10800,
  "days": [
    {
      "date": "2026-11-22",
      "temperatureMaxC": 31.7,
      "temperatureMinC": 20.9,
      "precipitationMm": 7,
      "sunrise": "2026-11-22T05:11",
      "sunset": "2026-11-22T18:33"
    },
    {
      "date": "2026-11-23",
      "temperatureMaxC": 29.1,
      "temperatureMinC": 21.7,
      "precipitationMm": 9.9,
      "sunrise": "2026-11-23T05:11",
      "sunset": "2026-11-23T18:34"
    }
  ],
  "attribution": {
    "provider": "Open-Meteo",
    "url": "https://open-meteo.com/",
    "license": "CC BY 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by/4.0/"
  }
}
```

The `attribution` field is in every response: the data license (CC BY 4.0) requires showing it together with the forecast.

How it works:

- **Cache:** the coordinate is rounded to 2 decimals (cells of about 1.1 km), and locations in the same cell share the same forecast for `WEATHER_CACHE_TTL_SECONDS` (1 h by default). The cache lives in MongoDB, in the `weather_forecasts` collection, with a TTL index. Since MongoDB only removes expired documents every 60 s, reads also check the expiry. If the cache fails, the forecast comes straight from Open-Meteo.
- **Timeout and retries:** each attempt has 3 s. On `5xx` or a network error, the API retries up to 2 times, waiting 250 ms and then 750 ms. Timeouts and `429` are not retried.
- **Open-Meteo failures:**
  - `5xx` (after the retries) or an invalid response: `502`;
  - `429`: `503` with `Retry-After` (the API never passes the `429` on);
  - timeout: `504`.
- **Circuit breaker:** after 5 calls to Open-Meteo fail in a row (`5xx`, network error, invalid response or timeout), the API stops calling it for 30 s and answers `503` right away, with `Retry-After`, instead of making the client wait for timeouts. Forecasts already in the cache are still served. After the 30 s, one trial call goes to Open-Meteo: if it works, everything is back to normal; if it fails, another 30 s pause. A `429` does not count as a failure, since Open-Meteo is up in that case and just asked to wait.

### Example: category incompatible with the environment (422)

A trail (`trail`) can only be in a `nature` environment.

**Bash**

```bash
curl -i -X POST http://localhost:3000/v1/locations \
  -H "Content-Type: application/json" \
  -d '{"name":"Trilha do Ibirapuera","description":"Trilha curta entre as arvores do parque.","category":"trail","environment":"urban","coordinates":{"lat":-23.5874,"lon":-46.6576}}'
```

**PowerShell**

`Invoke-RestMethod` throws on error responses; the body is in `$_.ErrorDetails.Message`:

```powershell
$body = @{
  name        = 'Trilha do Ibirapuera'
  description = 'Trilha curta entre as arvores do parque.'
  category    = 'trail'
  environment = 'urban'
  coordinates = @{ lat = -23.5874; lon = -46.6576 }
} | ConvertTo-Json

try {
  Invoke-RestMethod -Method Post -Uri http://localhost:3000/v1/locations `
    -ContentType 'application/json' -Body $body
} catch {
  $_.ErrorDetails.Message
}
```

**Response `422 Unprocessable Entity`** (`Content-Type: application/problem+json`):

```json
{
  "category": "trail",
  "environment": "urban",
  "allowedEnvironments": ["nature"],
  "type": "https://github.com/luskation/roles-catalog-api/blob/main/docs/errors.md#incompatible-environment",
  "title": "Incompatible environment",
  "status": 422,
  "detail": "A trail must be in a nature environment, not urban.",
  "instance": "ca60638d-8503-4168-aa1d-d1c99c08dd5c"
}
```

### Example: duplicate location (409)

With Parque Ibirapuera already registered, a park with a similar name about 45 m away is rejected. The "similar name" criterion is in [`docs/duplicate-detection.md`](docs/duplicate-detection.md).

**Bash**

```bash
curl -i -X POST http://localhost:3000/v1/locations \
  -H "Content-Type: application/json" \
  -d '{"name":"Parque do Ibirapuera","description":"O mesmo parque, cadastrado de novo por outra pessoa.","category":"park","environment":"urban","coordinates":{"lat":-23.5870,"lon":-46.6576}}'
```

**PowerShell**

```powershell
$body = @{
  name        = 'Parque do Ibirapuera'
  description = 'O mesmo parque, cadastrado de novo por outra pessoa.'
  category    = 'park'
  environment = 'urban'
  coordinates = @{ lat = -23.5870; lon = -46.6576 }
} | ConvertTo-Json

try {
  Invoke-RestMethod -Method Post -Uri http://localhost:3000/v1/locations `
    -ContentType 'application/json' -Body $body
} catch {
  $_.ErrorDetails.Message
}
```

**Response `409 Conflict`** (`Content-Type: application/problem+json`):

```json
{
  "conflictingLocationId": "1e831ba4-7d70-446f-9e0b-f8e416525c33",
  "distanceMeters": 44.5,
  "type": "https://github.com/luskation/roles-catalog-api/blob/main/docs/errors.md#duplicate-location",
  "title": "Duplicate location",
  "status": 409,
  "detail": "A similar location of the same category already exists 44.5 m away.",
  "instance": "ad30764d-4507-4260-b636-24634b193dba"
}
```

`conflictingLocationId` is the location that already exists.

### Example: missing required field (400)

The same request, without the `name` field. Each problem comes in `errors`, with a `pointer` (JSON Pointer) to the field in the body. Unknown fields are rejected too, because the body is validated in strict mode.

**Bash**

```bash
curl -i -X POST http://localhost:3000/v1/locations \
  -H "Content-Type: application/json" \
  -d '{"description":"Parque urbano com lagos, museus e ciclovia.","category":"park","environment":"urban","coordinates":{"lat":-23.5874,"lon":-46.6576}}'
```

**PowerShell**

```powershell
$body = @{
  description = 'Parque urbano com lagos, museus e ciclovia.'
  category    = 'park'
  environment = 'urban'
  coordinates = @{ lat = -23.5874; lon = -46.6576 }
} | ConvertTo-Json

try {
  Invoke-RestMethod -Method Post -Uri http://localhost:3000/v1/locations `
    -ContentType 'application/json' -Body $body
} catch {
  $_.ErrorDetails.Message
}
```

**Response `400 Bad Request`** (`Content-Type: application/problem+json`):

```json
{
  "type": "about:blank",
  "title": "Bad Request",
  "status": 400,
  "detail": "The request contains invalid fields.",
  "errors": [{ "pointer": "/name", "detail": "is required" }],
  "instance": "7bfa502e-1312-444a-9746-c9450074a095"
}
```

### Rate limiting (429)

Each client (identified by IP) has a per-route quota every minute:

| Operation                                                    | Requests per minute |
| ------------------------------------------------------------ | ------------------- |
| `GET /v1/locations` and `GET /v1/locations/:id`              | 100                 |
| `POST /v1/locations`, `PATCH` and `DELETE /v1/locations/:id` | 20                  |
| `GET /v1/locations/:id/forecast`                             | 30                  |

Writes and forecasts are stricter: a write runs the duplicate check, and every forecast missing the cache spends the Open-Meteo quota, which all clients share. Rejected requests (`400`, `404`, `428`...) count too.

Past the limit, the response is `429` with `Retry-After` in seconds, the same value as `retryAfterSeconds` in the body:

```json
{
  "type": "about:blank",
  "title": "Too Many Requests",
  "status": 429,
  "detail": "This operation allows 20 requests per minute per client. Try again later.",
  "retryAfterSeconds": 42,
  "instance": "7bfa502e-1312-444a-9746-c9450074a095"
}
```

Counts live in memory, in each API instance: with several instances, each one counts on its own. Behind a reverse proxy every client arrives with the proxy's IP, so the proxy must forward the real IP and Express must trust it (`trust proxy`), which is not configured yet.

## Tests and quality

| Script                     | What it does                                                                                  |
| -------------------------- | --------------------------------------------------------------------------------------------- |
| `npm run lint`             | ESLint with the `typescript-eslint` `strict-type-checked` rules.                              |
| `npm run format`           | Prettier: fixes file formatting.                                                              |
| `npm run format:check`     | Prettier: check only; fails if any file is not formatted.                                     |
| `npm run typecheck`        | TypeScript type check (`tsc --noEmit`).                                                       |
| `npm test`                 | Unit and integration tests (with `mongodb-memory-server`).                                    |
| `npm run test:e2e`         | End-to-end API tests (Supertest + `mongodb-memory-server`).                                   |
| `npm run test:cov`         | All tests (unit, integration and e2e) with a coverage report in `coverage/`; fails below 80%. |
| `npm run build`            | Compiles to `dist/`.                                                                          |
| `npm run seed`             | Adds the sample locations to the database in `.env`. Safe to run again.                       |
| `npm run openapi:generate` | Generates `openapi.json` from the code. Does not need MongoDB.                                |
| `npm run openapi:check`    | Fails if the versioned `openapi.json` is out of date.                                         |

One of the e2e tests (`test/narrative.e2e-spec.ts`) walks through the full life of a location, in the order of the challenge scenario: Ana creates a park, Bruno tries to create the same park and is rejected as a duplicate, Carla lists and reads it, Ana edits it, has a second edit on the same day rejected, checks the forecast and finally deletes the location.

Tests do not use your MongoDB: `mongodb-memory-server` starts a temporary one. On the first run it downloads the MongoDB binary (about 120 MB), so that run takes longer.

CI (GitHub Actions) runs lint, formatting, typecheck, all tests with a minimum coverage of 80%, build and `openapi:check` on every pull request, plus security checks (Semgrep, Gitleaks and `npm audit`). After merging into `main`, the same checks run on Linux, Windows and macOS.

## Architecture

Modular monolith (one NestJS module per context) with hexagonal architecture inside each module and lightweight DDD. The dependency rule always points inward: `presentation → application → domain`. The `infrastructure` layer implements the _ports_ (interfaces) defined in `application`, and `domain` is plain TypeScript, with no NestJS, MongoDB or Zod.

```mermaid
flowchart LR
  subgraph locations["locations module"]
    direction TB
    LP["presentation<br/>controller, Zod DTOs"] --> LA["application<br/>CreateLocation, ListLocations, GetLocation, UpdateLocation, DeleteLocation, GetLocationForecast<br/>LocationRepository port"]
    LA --> LD["domain<br/>Location, Coordinates, LocationName"]
    LI["infrastructure<br/>MongoLocationRepository, mappers"] -. implements .-> LA
    LI --> LD
  end

  subgraph shared["shared"]
    direction TB
    SC["config<br/>.env validation"]
    SDB["database<br/>MongoClient"]
    SH["http<br/>problem+json errors, request id"]
    SD["domain<br/>Clock port, DomainError"]
  end

  subgraph weather["weather module"]
    direction TB
    WA["application<br/>WeatherProvider port"] --> WD["domain<br/>Forecast, coordinate grid, provider errors"]
    WI["infrastructure<br/>OpenMeteoWeatherProvider, Mongo cache"] -. implements .-> WA
  end

  LI --> SDB
  LA --> SD
  LP --> SH
  WI --> SDB
  LA --> WA
```

The `weather` module does not know about locations: it only receives a coordinate. The forecast route lives in `locations`, which finds the location and asks for the forecast through the `WeatherProvider` port.

## Troubleshooting

<details>
<summary><code>npm error code EBADENGINE</code> on <code>npm ci</code></summary>

```text
npm error notsup Required: {"node":">=24.0.0 <25.0.0"}
npm error notsup Actual:   {"npm":"10.9.9","node":"v22.23.5"}
```

The active Node is not version 24. Run `fnm install` and `fnm use` in the project folder (or install Node 24) and check with `node -v`.

</details>

<details>
<summary><code>MongoServerSelectionError: connect ECONNREFUSED 127.0.0.1:27017</code></summary>

MongoDB is not running or not on that port. The API gives up after 5 seconds.

- Linux: `sudo systemctl start mongod` and `systemctl status mongod`
- macOS: `brew services start mongodb-community@9.0`
- Windows: `net start MongoDB` (administrator PowerShell)
- Atlas: check that your IP is in the **IP Access List** and that the username and password in `MONGODB_URI` are correct.

</details>

<details>
<summary><code>Error: listen EADDRINUSE: address already in use :::3000</code></summary>

Another program is already using port 3000. Change `PORT` in `.env` (e.g. `PORT=3001`) or stop the other program.

</details>

<details>
<summary><code>Error: Invalid environment configuration</code></summary>

```text
Error: Invalid environment configuration:
  - MONGODB_DB: is required
  - MONGODB_URI: is required
```

`.env` or one of its variables is missing. Copy `.env.example` (see [Configuration](#configuration)). The message lists each problematic variable without showing its value.

</details>

<details>
<summary>PowerShell: <code>... cannot be loaded because running scripts is disabled on this system</code></summary>

The Windows execution policy blocks scripts, including `npm.ps1` and the fnm profile. Allow them for your user and open a new PowerShell:

```powershell
Set-ExecutionPolicy -ExecutionPolicy RemoteSigned -Scope CurrentUser
```

Source: [about_Execution_Policies](https://learn.microsoft.com/powershell/module/microsoft.powershell.core/about/about_execution_policies).

</details>

<details>
<summary><code>npm run format:check</code> fails on Windows (CRLF line endings)</summary>

The project uses LF line endings (`.gitattributes` and `.editorconfig`). If your editor saved a file with CRLF, Prettier reports a difference. Fix it with:

```bash
npm run format
```

To avoid it, set your editor to LF (in VS Code, the EditorConfig extension does this for you).

</details>
