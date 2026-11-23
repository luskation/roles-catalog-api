# syntax=docker/dockerfile:1

# A imagem vai fixada pelo digest, igual fazemos com as actions do CI. Assim o build não muda
# sozinho quando sai uma versão nova da tag. Hoje esse digest é o Node.js 24.22.3.
ARG NODE_IMAGE=node:24-alpine@sha256:116b800c3754b440ee0aa3ed2f20f5bf3d99a554bfd9adeea09ea8017f6e85f5

# Primeiro estágio: instala tudo e compila.
FROM ${NODE_IMAGE} AS build
WORKDIR /app

COPY package.json package-lock.json .npmrc ./
# Sem os scripts de instalação, o husky não tenta configurar hooks do Git e o mongodb-memory-server
# não baixa o mongod. Os dois só fazem sentido na máquina de quem desenvolve.
RUN npm ci --ignore-scripts

COPY nest-cli.json tsconfig.json tsconfig.build.json ./
COPY src ./src
RUN npm run build

# Segundo estágio: só as dependências de produção, que são as que vão para a imagem final.
FROM ${NODE_IMAGE} AS deps
WORKDIR /app

COPY package.json package-lock.json .npmrc ./
RUN npm ci --omit=dev --ignore-scripts && npm cache clean --force

# Estágio final: só o que a API precisa para rodar.
FROM ${NODE_IMAGE} AS runtime
WORKDIR /app
ENV NODE_ENV=production

# Depois que as dependências estão instaladas, o npm não tem mais uso aqui. Melhor tirar do container.
RUN rm -rf /usr/local/lib/node_modules /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack

COPY --from=deps --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/dist ./dist
COPY --chown=node:node package.json ./

# A imagem oficial já vem com o usuário node, e a API não precisa de root para nada.
USER node

EXPOSE 3000

# O healthcheck chama a listagem porque ela consulta o MongoDB: se o banco cair, o container deixa
# de ficar saudável também. Vai com o fetch do próprio Node porque o alpine não vem com curl.
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:' + (process.env.PORT || 3000) + '/v1/locations?limit=1').then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]

CMD ["node", "dist/main.js"]
