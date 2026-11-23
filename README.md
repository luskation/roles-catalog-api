🇧🇷 Português | [🇺🇸 English](README.en.md)

# Rolês API

[![CI](https://github.com/luskation/roles-catalog-api/actions/workflows/ci.yaml/badge.svg)](https://github.com/luskation/roles-catalog-api/actions/workflows/ci.yaml)

API REST de um catálogo de locais com pegada de natureza, da trilha ao parque do bairro.

## Sumário

- [Status do projeto](#status-do-projeto)
- [Stack](#stack)
- [Pré-requisitos](#pré-requisitos)
- [Instalação do Node.js](#instalação-do-nodejs)
- [MongoDB](#mongodb)
- [Configuração](#configuração)
- [Como rodar](#como-rodar)
- [Docker (opcional)](#docker-opcional)
- [Documentação da API](#documentação-da-api)
- [Testes e qualidade](#testes-e-qualidade)
- [Arquitetura](#arquitetura)
- [Solução de problemas](#solução-de-problemas)

## Status do projeto

| Regra | Descrição                             | Status          |
| ----- | ------------------------------------- | --------------- |
| RN-01 | Cadastro de local                     | ✅ implementada |
| RN-02 | Leitura pública (listagem e consulta) | ✅ implementada |
| RN-03 | Recusa de locais duplicados           | ✅ implementada |
| RN-04 | Edição de local                       | ✅ implementada |
| RN-05 | Limite de uma edição por dia          | ✅ implementada |
| RN-06 | Exclusão de local                     | ✅ implementada |
| RN-07 | Previsão do tempo (Open-Meteo)        | ✅ implementada |

Hoje a API expõe `POST /v1/locations`, `GET /v1/locations`, `GET /v1/locations/:id`, `PATCH /v1/locations/:id`, `DELETE /v1/locations/:id` e `GET /v1/locations/:id/forecast`.

## Stack

| Camada    | Tecnologia                                                  |
| --------- | ----------------------------------------------------------- |
| Runtime   | Node.js 24 (LTS)                                            |
| Framework | NestJS 11.2.11 (Express)                                    |
| Linguagem | TypeScript 6.0.3 (`strict`)                                 |
| Banco     | MongoDB, com o driver oficial `mongodb` 7.9.0 (sem ODM)     |
| Validação | Zod 4.6.7 (via `nestjs-zod`)                                |
| Testes    | Jest 30.5.2, Supertest, `mongodb-memory-server`, msw 2.15.0 |

## Pré-requisitos

| Ferramenta                           | Versão                                       | Observação                                          |
| ------------------------------------ | -------------------------------------------- | --------------------------------------------------- |
| [Git](https://git-scm.com/downloads) | qualquer recente                             | para clonar o repositório                           |
| Node.js                              | **24.x**                                     | veja [Instalação do Node.js](#instalação-do-nodejs) |
| npm                                  | o que vem com o Node 24                      |                                                     |
| MongoDB                              | 9.0 local **ou** um cluster no MongoDB Atlas | veja [MongoDB](#mongodb)                            |

A versão do Node é obrigatória. O `.nvmrc` fixa a versão 24, o `package.json` declara `"engines": { "node": ">=24.0.0 <25.0.0" }` e o `.npmrc` liga `engine-strict=true`. Com qualquer outra versão, o `npm ci` para com o erro `EBADENGINE` antes de instalar qualquer coisa.

Clone o repositório e entre na pasta (igual em Bash e PowerShell):

```bash
git clone https://github.com/luskation/roles-catalog-api.git
cd roles-catalog-api
```

## Instalação do Node.js

O caminho recomendado é o [fnm](https://github.com/Schniz/fnm) (Fast Node Manager): ele lê o `.nvmrc` do projeto e instala a versão certa.

<details>
<summary><strong>Linux</strong></summary>

O script de instalação precisa de `curl` e `unzip`. Em Ubuntu/Debian:

```bash
sudo apt-get install -y curl unzip
curl -fsSL https://fnm.vercel.app/install | bash
```

O script já adiciona a configuração do fnm ao `~/.bashrc` (ou `~/.zshrc`). **Feche e abra o terminal** para carregar.

</details>

<details>
<summary><strong>macOS</strong></summary>

Com o [Homebrew](https://brew.sh/):

```bash
brew install fnm
```

Adicione esta linha ao fim do `~/.zshrc` (shell padrão do macOS) e abra um terminal novo:

```bash
eval "$(fnm env --use-on-cd --shell zsh)"
```

Se você usa Bash, troque por `eval "$(fnm env --use-on-cd --shell bash)"` no `~/.bashrc`.

</details>

<details>
<summary><strong>Windows (PowerShell)</strong></summary>

1. Libere a execução de scripts para o seu usuário. Sem isso, o PowerShell recusa o perfil do fnm e o próprio `npm` (que no PowerShell roda como `npm.ps1`). Não precisa de administrador:

   ```powershell
   Set-ExecutionPolicy -ExecutionPolicy RemoteSigned -Scope CurrentUser
   ```

2. Instale o fnm:

   ```powershell
   winget install Schniz.fnm
   ```

3. Feche e abra o PowerShell. Crie o arquivo de perfil, se ainda não existir, e abra para edição:

   ```powershell
   if (-not (Test-Path $profile)) { New-Item $profile -Force }
   Invoke-Item $profile
   ```

4. Adicione esta linha ao fim do perfil, salve e abra um PowerShell novo:

   ```powershell
   fnm env --use-on-cd --shell powershell | Out-String | Invoke-Expression
   ```

</details>

Com o fnm configurado, dentro da pasta do projeto (igual em Bash e PowerShell):

```bash
fnm install
fnm use
node -v
```

O `fnm install` e o `fnm use` sem argumento leem a versão do `.nvmrc`. O `node -v` deve mostrar `v24.x.x`. Com o `--use-on-cd`, o fnm troca de versão sozinho sempre que você entra na pasta.

**Alternativa sem fnm:** baixe o instalador oficial em [nodejs.org/en/download](https://nodejs.org/en/download). A página destaca a versão LTS mais nova; escolha a **v24** na lista de versões. Depois confira com `node -v`.

## MongoDB

### Local (caminho principal)

Instruções da [documentação oficial do MongoDB 9.0 Community](https://www.mongodb.com/docs/manual/administration/install-community/).

<details>
<summary><strong>Linux (Ubuntu 22.04 / 24.04 e Debian 12)</strong></summary>

Fonte: [Install MongoDB Community on Linux](https://www.mongodb.com/docs/manual/administration/install-community-linux/).

1. Importe a chave pública do repositório:

   ```bash
   sudo apt-get install -y gnupg curl
   curl -fsSL https://pgp.mongodb.com/server-9.asc | \
      sudo gpg -o /usr/share/keyrings/mongodb-server-9.gpg \
      --dearmor
   ```

2. Adicione o repositório. Use **só a linha** da sua distribuição:

   ```bash
   # Ubuntu 24.04 (Noble)
   echo "deb [ arch=amd64,arm64 signed-by=/usr/share/keyrings/mongodb-server-9.gpg ] https://repo.mongodb.org/apt/ubuntu noble/mongodb-org/9.0 multiverse" | sudo tee /etc/apt/sources.list.d/mongodb-org-9.0.list

   # Ubuntu 22.04 (Jammy)
   echo "deb [ arch=amd64,arm64 signed-by=/usr/share/keyrings/mongodb-server-9.gpg ] https://repo.mongodb.org/apt/ubuntu jammy/mongodb-org/9.0 multiverse" | sudo tee /etc/apt/sources.list.d/mongodb-org-9.0.list

   # Debian 12 (Bookworm)
   echo "deb [ signed-by=/usr/share/keyrings/mongodb-server-9.gpg ] https://repo.mongodb.org/apt/debian bookworm/mongodb-org/9.0 main" | sudo tee /etc/apt/sources.list.d/mongodb-org-9.0.list
   ```

3. Instale e inicie o serviço. O pacote `mongodb-org` já inclui o `mongosh`:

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

Fonte: [Install MongoDB Community on macOS](https://www.mongodb.com/docs/manual/tutorial/install-mongodb-on-os-x/). Requer macOS 15 ou mais novo.

```bash
xcode-select --install   # se ainda não tiver as Command Line Tools
brew tap mongodb/brew
brew update
brew install mongodb-community@9.0
brew services start mongodb-community@9.0
brew services list
```

O `brew services list` deve mostrar `mongodb-community` como `started`. O `mongosh` vem junto.

</details>

<details>
<summary><strong>Windows (instalador MSI)</strong></summary>

Fonte: [Install MongoDB Community on Windows](https://www.mongodb.com/docs/manual/tutorial/install-mongodb-on-windows/). Suporta Windows 11 e Windows Server 2022 (x86_64).

1. No [MongoDB Download Center](https://www.mongodb.com/try/download/community), escolha a versão **9.0**, a plataforma **Windows** e o pacote **msi**. Baixe e execute.
2. No assistente, escolha **Complete** e deixe marcado **Install MongoD as a Service** (usuário _Network Service_, o padrão). O MongoDB Compass é opcional.
3. Ao terminar, o serviço `MongoDB` já está rodando. Se precisar iniciar à mão, num PowerShell como administrador:

   ```powershell
   net start MongoDB
   ```

4. O MSI **não** inclui o `mongosh`. Baixe o instalador em [MongoDB Shell Download](https://www.mongodb.com/try/download/shell) (plataforma _Windows 64-bit (10+) (MSI)_), instale e abra um PowerShell novo. Fonte: [Install mongosh](https://www.mongodb.com/docs/mongodb-shell/install/).

</details>

### MongoDB Atlas (alternativa)

Se não quiser instalar o MongoDB, use um cluster gratuito no [MongoDB Atlas](https://www.mongodb.com/cloud/atlas/register):

1. Crie a conta e um cluster **Free**.
2. Crie um usuário de banco (_Database User_) com usuário e senha.
3. Em **Database & Network Access → IP Access List**, clique em **Add IP Address** e depois em **Add Your Current IP Address**. Evite `0.0.0.0/0`: libera acesso de qualquer lugar.
4. No cluster, clique em **Connect → Drivers** e copie a connection string. Ela tem este formato:

   ```text
   mongodb+srv://<db_username>:<db_password>@<cluster>.mongodb.net/?retryWrites=true&w=majority
   ```

5. Troque `<db_username>` e `<db_password>` pelos dados do passo 2 e use a string inteira no `MONGODB_URI` (veja [Configuração](#configuração)). Se a senha tiver caracteres como `@`, `:` ou `/`, codifique-os (ex.: `@` vira `%40`).

Fonte: [Connect via drivers](https://www.mongodb.com/docs/atlas/driver-connection/) e [IP Access List](https://www.mongodb.com/docs/atlas/security/ip-access-list/).

### Verificar a conexão

Igual em Bash e PowerShell:

```bash
mongosh --eval "db.runCommand({ ping: 1 })"
```

A resposta esperada é `{ ok: 1 }`. Para o Atlas, passe a connection string: `mongosh "<sua connection string>" --eval "db.runCommand({ ping: 1 })"`.

## Configuração

Copie o arquivo de exemplo:

```bash
cp .env.example .env              # Linux/macOS
```

```powershell
Copy-Item .env.example .env       # Windows (PowerShell)
```

Os valores do exemplo já funcionam com o MongoDB local. Para o Atlas, troque só o `MONGODB_URI`.

| Variável                    | Obrigatória | Padrão                          | Descrição                                                                                                          |
| --------------------------- | ----------- | ------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `PORT`                      | não         | `3000`                          | Porta HTTP da API.                                                                                                 |
| `LOG_LEVEL`                 | não         | `info`                          | Nível de log: `fatal`, `error`, `warn`, `info`, `debug`, `trace` ou `silent`.                                      |
| `CORS_ORIGINS`              | não         | vazio                           | Origens liberadas no CORS, separadas por vírgula (ex.: `https://app.example.com`). Vazio desliga o CORS.           |
| `MONGODB_URI`               | **sim**     | —                               | Connection string, começando com `mongodb://` ou `mongodb+srv://`. No `.env.example`: `mongodb://localhost:27017`. |
| `MONGODB_DB`                | **sim**     | —                               | Nome do banco. No `.env.example`: `roles`.                                                                         |
| `OPEN_METEO_BASE_URL`       | não         | `https://api.open-meteo.com/v1` | URL da API do Open-Meteo, usada pela previsão (RN-07).                                                             |
| `WEATHER_CACHE_TTL_SECONDS` | não         | `3600`                          | Validade do cache da previsão, em segundos.                                                                        |
| `DUPLICATE_RADIUS_METERS`   | não         | `100`                           | Raio da checagem de duplicidade (RN-03), em metros.                                                                |

Todas as variáveis são validadas no boot: se alguma estiver faltando ou inválida, a API não sobe e mostra quais são (veja [Solução de problemas](#solução-de-problemas)).

## Como rodar

Com o MongoDB rodando e o `.env` criado (igual em Bash e PowerShell):

```bash
npm ci
npm run start:dev
```

A API sobe em **http://localhost:3000** (ou na porta do `PORT`) e reinicia sozinha a cada mudança no código.

Para rodar o build de produção:

```bash
npm run build
npm run start:prod
```

### Dados de exemplo

Para começar com o catálogo populado:

```bash
npm run seed
```

O comando compila o projeto e cadastra 21 locais reais do Brasil no banco do `.env`, cobrindo as 10 categorias e os dois ambientes: Parque Ibirapuera, Cataratas do Iguaçu, Pico da Bandeira, Baía do Sancho e outros. As coordenadas são aproximadas.

Pode rodar quantas vezes quiser: o seed cadastra pelos mesmos use cases da API, e a regra de duplicidade (RN-03) recusa o que já existe. Na segunda vez, todos aparecem como `Skipped ... already in the catalog`. Se você editar o nome ou mover um local de exemplo, o seed pode cadastrá-lo de novo, porque ele deixa de ser parecido com o original.

## Docker (opcional)

Caminho alternativo, para quem tem Docker e quer subir tudo sem instalar Node.js nem MongoDB. O caminho principal continua sendo o das seções acima.

Requer Docker com Compose v2 (`docker compose version`). Na raiz do projeto:

```bash
docker compose up --build
```

Sobem dois containers:

| Serviço | O quê                                                                                    |
| ------- | ---------------------------------------------------------------------------------------- |
| `api`   | A API em **http://localhost:3000**, com o Swagger UI em http://localhost:3000/docs       |
| `mongo` | MongoDB 9.0, sem porta publicada (só a API acessa) e com os dados no volume `mongo-data` |

A API só sobe depois que o MongoDB responde, e o container dela fica `healthy` quando a listagem responde. A configuração está no `compose.yaml`; o seu `.env` **não** é usado, porque o `MONGODB_URI` dele aponta para `localhost`, que dentro do container não é o MongoDB.

Para carregar os [dados de exemplo](#dados-de-exemplo), com os containers rodando:

```bash
docker compose exec api node dist/seed.js
```

Para parar:

```bash
docker compose down      # mantém os dados
docker compose down -v   # apaga também o volume do MongoDB
```

Se a porta 3000 já estiver em uso, troque o lado esquerdo de `'3000:3000'` no `compose.yaml` (ex.: `'3001:3000'`).

A imagem da API é multi-stage: compila num estágio, instala só as dependências de produção em outro e roda num terceiro, sem compilador, sem npm e com o usuário `node` (não root). O container roda com sistema de arquivos somente leitura e sem capabilities do Linux.

## Documentação da API

Com a API rodando:

| O quê                          | Onde                            |
| ------------------------------ | ------------------------------- |
| Swagger UI                     | http://localhost:3000/docs      |
| Spec OpenAPI (JSON)            | http://localhost:3000/docs-json |
| Spec versionada no repositório | [`openapi.json`](openapi.json)  |

O `openapi.json` é gerado a partir do código (`npm run openapi:generate`) e o CI falha se ele estiver desatualizado.

Todos os erros seguem o formato `application/problem+json` ([RFC 9457](https://www.rfc-editor.org/rfc/rfc9457)). O campo `instance` é o mesmo valor do header `X-Request-Id`.

### Exemplo: cadastrar um local

**Bash**

```bash
curl -i -X POST http://localhost:3000/v1/locations \
  -H "Content-Type: application/json" \
  -d '{"name":"Parque Ibirapuera","description":"Parque urbano com lagos, museus e ciclovia.","category":"park","environment":"urban","coordinates":{"lat":-23.5874,"lon":-46.6576}}'
```

**PowerShell**

No PowerShell, `curl` é um alias do `Invoke-WebRequest`. Use o `Invoke-RestMethod`:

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

**Resposta `201 Created`** (só os headers principais):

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

### Exemplo: listar e buscar locais

A listagem é pública e paginada (`page` começa em 1; `limit` padrão 20, máximo 100), com os mais novos primeiro. Os filtros `category`, `environment` e `q` se combinam; o `q` busca parte do nome sem diferenciar maiúsculas, acentos e pontuação.

**Bash**

```bash
curl -i "http://localhost:3000/v1/locations?environment=nature&q=jaragua&limit=10"
```

**PowerShell**

```powershell
Invoke-RestMethod -Uri 'http://localhost:3000/v1/locations?environment=nature&q=jaragua&limit=10' |
  ConvertTo-Json -Depth 5
```

**Resposta `200 OK`**:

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

Uma página depois da última responde `200` com `data` vazio. Valores fora dos limites respondem `400`.

### Exemplo: consultar um local

Troque o id pelo `id` devolvido no cadastro.

**Bash**

```bash
curl -i http://localhost:3000/v1/locations/573b18c9-e59d-4efa-8153-0f5cc13cbc56
```

**PowerShell**

O `Invoke-WebRequest` (e não o `Invoke-RestMethod`) dá acesso aos headers:

```powershell
$res = Invoke-WebRequest -Uri http://localhost:3000/v1/locations/573b18c9-e59d-4efa-8153-0f5cc13cbc56
$res.Headers['ETag']
$res.Content
```

**Resposta `200 OK`** (só os headers principais):

```http
HTTP/1.1 200 OK
X-Request-Id: 5095c3ea-4a16-4b82-ad0c-067b89b31060
ETag: "1"
Content-Type: application/json; charset=utf-8
```

O corpo é o mesmo do cadastro. O `ETag` é a versão atual do local: a edição e a exclusão exigem esse valor no header `If-Match`. Um id que não é UUID responde `400`, e um UUID que não existe responde `404`.

### Exemplo: editar um local

A edição é parcial: mande só os campos que mudam. Todo campo pode mudar, menos o `id`, com as mesmas regras do cadastro. O header `If-Match` é obrigatório e leva o `ETag` da última leitura; ele garante que ninguém editou o local nesse meio-tempo. Troque o id pelo do seu local.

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

**Resposta `200 OK`** (só os headers principais):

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

O `ETag` passou para `"2"`: a próxima edição precisa usar esse valor. Repetir a requisição acima com `If-Match: "1"` responde `412`:

```json
{
  "type": "about:blank",
  "title": "Precondition Failed",
  "status": 412,
  "detail": "Location 6f251da4-9c02-4d60-809d-db891c362cef has changed since it was read. Get it again and retry with the new ETag.",
  "instance": "e5c24fff-63f2-4997-9956-e177ad7ee01f"
}
```

Outros casos:

- sem o `If-Match`: `428`;
- body vazio (`{}`): `400`;
- edição que não muda nada (ex.: o mesmo nome): `200` com o mesmo `ETag`, sem contar como edição;
- se mudar nome, categoria ou coordenada, a duplicidade é checada de novo: `409` se virar duplicado de outro local;
- segunda edição no mesmo dia: `409` com `nextEditAllowedAt`, o instante (em UTC) em que a próxima edição é aceita.

O limite é de **uma edição por dia no fuso `America/Sao_Paulo`**: o dia vira à meia-noite de São Paulo (03:00 UTC), seja qual for o fuso do cliente ou do servidor. As datas continuam em UTC no banco e na API. A decisão e os casos de borda estão em [`docs/edit-limit.md`](docs/edit-limit.md).

### Exemplo: excluir um local

A exclusão é física (_hard delete_): o local sai do banco e o id passa a responder `404`. Como na edição, o header `If-Match` é obrigatório e leva o `ETag` da última leitura, para ninguém apagar um local que mudou desde então. Não há limite diário para exclusões. Depois da edição acima, o `ETag` é `"2"`.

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

**Resposta `204 No Content`**, sem corpo.

Outros casos:

- sem o `If-Match`: `428`;
- `If-Match` desatualizado (o local foi editado depois da leitura): `412`, e o local continua lá;
- id que não existe (ou já excluído): `404`.

### Exemplo: previsão do tempo de um local

A previsão vem do [Open-Meteo](https://open-meteo.com/) e cobre os próximos 7 dias: temperatura máxima e mínima, precipitação, nascer e pôr do sol. Datas e horários estão no fuso do local (campo `timezone`), sem offset. Troque o id pelo de um local existente (um local excluído responde `404`).

**Bash**

```bash
curl -i http://localhost:3000/v1/locations/6f251da4-9c02-4d60-809d-db891c362cef/forecast
```

**PowerShell**

```powershell
Invoke-RestMethod -Uri http://localhost:3000/v1/locations/6f251da4-9c02-4d60-809d-db891c362cef/forecast | ConvertTo-Json -Depth 5
```

**Resposta `200 OK`** (trecho: 2 dos 7 dias):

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

O campo `attribution` vem em toda resposta: a licença dos dados (CC BY 4.0) exige que ele seja mostrado junto com a previsão.

Como funciona:

- **Cache:** a coordenada é arredondada a 2 casas decimais (células de cerca de 1,1 km), e locais na mesma célula dividem a mesma previsão por `WEATHER_CACHE_TTL_SECONDS` (1 h por padrão). O cache fica no MongoDB, na coleção `weather_forecasts`, com índice TTL. Como o Mongo só remove documentos vencidos a cada 60 s, a leitura também confere a validade. Se o cache falhar, a previsão vem direto do Open-Meteo.
- **Timeout e retries:** cada tentativa tem 3 s. Em `5xx` ou erro de rede, a API tenta de novo até 2 vezes, esperando 250 ms e depois 750 ms. Timeout e `429` não são repetidos.
- **Falhas do Open-Meteo:**
  - `5xx` (depois dos retries) ou resposta inválida: `502`;
  - `429`: `503` com `Retry-After` (a API nunca repassa o `429`);
  - timeout: `504`.
- **Circuit breaker:** depois de 5 chamadas seguidas ao Open-Meteo falhando (`5xx`, erro de rede, resposta inválida ou timeout), a API para de chamá-lo por 30 s e responde `503` na hora, com `Retry-After`, em vez de fazer o cliente esperar os timeouts. Previsões que já estão no cache continuam saindo normalmente. Passados os 30 s, uma chamada de teste vai ao Open-Meteo: se der certo, tudo volta ao normal; se falhar, mais 30 s de pausa. O `429` não conta como falha, porque nesse caso o Open-Meteo está no ar e só pediu para esperar.

### Exemplo: categoria incompatível com o ambiente (422)

Uma trilha (`trail`) só pode estar em ambiente `nature`.

**Bash**

```bash
curl -i -X POST http://localhost:3000/v1/locations \
  -H "Content-Type: application/json" \
  -d '{"name":"Trilha do Ibirapuera","description":"Trilha curta entre as arvores do parque.","category":"trail","environment":"urban","coordinates":{"lat":-23.5874,"lon":-46.6576}}'
```

**PowerShell**

O `Invoke-RestMethod` lança exceção em respostas de erro; o corpo fica em `$_.ErrorDetails.Message`:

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

**Resposta `422 Unprocessable Entity`** (`Content-Type: application/problem+json`):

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

### Exemplo: local duplicado (409)

Com o Parque Ibirapuera já cadastrado, um parque de nome parecido a uns 45 m dali é recusado. O critério de "nome parecido" está em [`docs/duplicate-detection.md`](docs/duplicate-detection.md).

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

**Resposta `409 Conflict`** (`Content-Type: application/problem+json`):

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

O `conflictingLocationId` é o local que já existe.

### Exemplo: campo obrigatório ausente (400)

O mesmo cadastro, sem o campo `name`. Cada problema vem em `errors`, com um `pointer` (JSON Pointer) para o campo no body. Campos desconhecidos também são recusados, porque o body é validado em modo estrito.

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

**Resposta `400 Bad Request`** (`Content-Type: application/problem+json`):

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

### Limite de requisições (429)

Cada cliente (identificado pelo IP) tem uma cota por rota a cada minuto:

| Operação                                                   | Requisições por minuto |
| ---------------------------------------------------------- | ---------------------- |
| `GET /v1/locations` e `GET /v1/locations/:id`              | 100                    |
| `POST /v1/locations`, `PATCH` e `DELETE /v1/locations/:id` | 20                     |
| `GET /v1/locations/:id/forecast`                           | 30                     |

A escrita e a previsão são mais rígidas: a escrita passa pela checagem de duplicidade, e cada previsão fora do cache gasta a cota do Open-Meteo, que é a mesma para todos os clientes. Requisições recusadas (`400`, `404`, `428`...) também contam.

Passou do limite, a resposta é `429` com `Retry-After` em segundos, o mesmo valor de `retryAfterSeconds` no corpo:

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

A contagem fica em memória, em cada instância da API: com várias instâncias, cada uma conta à parte. Atrás de um proxy reverso, todos os clientes chegam com o IP do proxy, então ele precisa repassar o IP real e o Express precisa confiar nele (`trust proxy`), o que ainda não está configurado.

## Testes e qualidade

| Script                     | O que faz                                                                                                     |
| -------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `npm run lint`             | ESLint com as regras `strict-type-checked` do `typescript-eslint`.                                            |
| `npm run format`           | Prettier: corrige a formatação dos arquivos.                                                                  |
| `npm run format:check`     | Prettier: só verifica; falha se algum arquivo estiver fora do padrão.                                         |
| `npm run typecheck`        | Checagem de tipos do TypeScript (`tsc --noEmit`).                                                             |
| `npm test`                 | Testes unitários e de integração (com `mongodb-memory-server`).                                               |
| `npm run test:e2e`         | Testes end-to-end da API (Supertest + `mongodb-memory-server`).                                               |
| `npm run test:cov`         | Todos os testes (unitários, integração e e2e) com relatório de cobertura em `coverage/`; falha abaixo de 80%. |
| `npm run build`            | Compila para `dist/`.                                                                                         |
| `npm run seed`             | Cadastra os locais de exemplo no banco do `.env`. Pode rodar mais de uma vez.                                 |
| `npm run openapi:generate` | Gera o `openapi.json` a partir do código. Não precisa de MongoDB.                                             |
| `npm run openapi:check`    | Falha se o `openapi.json` versionado estiver desatualizado.                                                   |

Um dos testes e2e (`test/narrative.e2e-spec.ts`) percorre o ciclo inteiro de um local, na ordem do cenário do desafio: a Ana cadastra um parque, o Bruno tenta cadastrar o mesmo parque e é recusado por duplicidade, a Carla lista e consulta, a Ana edita, tem a segunda edição do dia recusada, consulta a previsão e, por fim, exclui o local.

Os testes não usam o seu MongoDB: o `mongodb-memory-server` sobe um MongoDB temporário. Na primeira execução ele baixa o binário do MongoDB (cerca de 120 MB), então ela demora mais.

O CI (GitHub Actions) roda lint, formatação, typecheck, todos os testes com cobertura mínima de 80%, build e `openapi:check` em todo pull request, além de checagens de segurança (Semgrep, Gitleaks e `npm audit`). Depois do merge na `main`, os mesmos checks rodam em Linux, Windows e macOS.

## Arquitetura

Monólito modular (um módulo NestJS por contexto) com arquitetura hexagonal dentro de cada módulo e DDD leve. A regra de dependência aponta sempre para dentro: `presentation → application → domain`. A camada `infrastructure` implementa os _ports_ (interfaces) definidos em `application`, e o `domain` é TypeScript puro, sem NestJS, MongoDB ou Zod.

```mermaid
flowchart LR
  subgraph locations["Módulo locations"]
    direction TB
    LP["presentation<br/>controller, DTOs Zod"] --> LA["application<br/>CreateLocation, ListLocations, GetLocation, UpdateLocation, DeleteLocation, GetLocationForecast<br/>port LocationRepository"]
    LA --> LD["domain<br/>Location, Coordinates, LocationName"]
    LI["infrastructure<br/>MongoLocationRepository, mappers"] -. implementa .-> LA
    LI --> LD
  end

  subgraph shared["shared"]
    direction TB
    SC["config<br/>validação do .env"]
    SDB["database<br/>MongoClient"]
    SH["http<br/>erros problem+json, request id"]
    SD["domain<br/>port Clock, DomainError"]
  end

  subgraph weather["Módulo weather"]
    direction TB
    WA["application<br/>port WeatherProvider"] --> WD["domain<br/>Forecast, grade de coordenadas, erros do provedor"]
    WI["infrastructure<br/>OpenMeteoWeatherProvider, cache Mongo"] -. implementa .-> WA
  end

  LI --> SDB
  LA --> SD
  LP --> SH
  WI --> SDB
  LA --> WA
```

O módulo `weather` não conhece os locais: recebe só uma coordenada. A rota de previsão fica em `locations`, que busca o local e pede a previsão pelo port `WeatherProvider`.

## Solução de problemas

<details>
<summary><code>npm error code EBADENGINE</code> no <code>npm ci</code></summary>

```text
npm error notsup Required: {"node":">=24.0.0 <25.0.0"}
npm error notsup Actual:   {"npm":"10.9.9","node":"v22.23.5"}
```

O Node ativo não é o 24. Rode `fnm install` e `fnm use` na pasta do projeto (ou instale o Node 24) e confira com `node -v`.

</details>

<details>
<summary><code>MongoServerSelectionError: connect ECONNREFUSED 127.0.0.1:27017</code></summary>

O MongoDB não está rodando ou não está nessa porta. A API desiste depois de 5 segundos.

- Linux: `sudo systemctl start mongod` e `systemctl status mongod`
- macOS: `brew services start mongodb-community@9.0`
- Windows: `net start MongoDB` (PowerShell como administrador)
- Atlas: confira se o seu IP está na **IP Access List** e se usuário e senha no `MONGODB_URI` estão certos.

</details>

<details>
<summary><code>Error: listen EADDRINUSE: address already in use :::3000</code></summary>

Outro programa já usa a porta 3000. Mude o `PORT` no `.env` (ex.: `PORT=3001`) ou encerre o outro programa.

</details>

<details>
<summary><code>Error: Invalid environment configuration</code></summary>

```text
Error: Invalid environment configuration:
  - MONGODB_DB: is required
  - MONGODB_URI: is required
```

Falta o `.env` ou alguma variável dele. Copie o `.env.example` (veja [Configuração](#configuração)). A mensagem lista cada variável com problema, sem mostrar o valor.

</details>

<details>
<summary>PowerShell: <code>... cannot be loaded because running scripts is disabled on this system</code></summary>

A política de execução do Windows bloqueia scripts, inclusive o `npm.ps1` e o perfil do fnm. Libere para o seu usuário e abra um PowerShell novo:

```powershell
Set-ExecutionPolicy -ExecutionPolicy RemoteSigned -Scope CurrentUser
```

Fonte: [about_Execution_Policies](https://learn.microsoft.com/powershell/module/microsoft.powershell.core/about/about_execution_policies).

</details>

<details>
<summary><code>npm run format:check</code> falha no Windows (fim de linha CRLF)</summary>

O projeto usa fim de linha LF (`.gitattributes` e `.editorconfig`). Se o editor salvou algum arquivo com CRLF, o Prettier acusa diferença. Corrija com:

```bash
npm run format
```

Para evitar, configure o editor para LF (no VS Code, a extensão EditorConfig aplica isso sozinha).

</details>
