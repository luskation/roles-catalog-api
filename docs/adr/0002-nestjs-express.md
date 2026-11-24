## Decisão

Escolhi o NestJS com o adapter padrão do Express. O principal motivo é que o próprio Bootcamp
disponibilizou um curso de NestJS, que já aborda conceitos interessantes de serem usados, como
testes e2e, rate limiting etc. Além disso, ele já oferece de forma nativa os recursos que a
arquitetura precisa: módulos para separar `locations`, `weather` e `shared`, injeção de
dependência para ligar os ports às suas implementações, e pipes, guards e filters (também
abordados no curso) para tratar validação.

Em comparação com o Fastify, que tem integração mais direta com o Zod e deixaria a arquitetura
ainda mais livre, o Nest me dá convenções prontas e reduz o risco de inconsistência dentro do
prazo de uma semana. O Express puro foi descartado porque exigiria montar validação, documentação
OpenAPI e tratamento de erros manualmente. Mantive o adapter do Express, e não o do Fastify,
porque o ganho de performance não é relevante neste escopo.

Aceito o risco de o framework "vazar" para o domínio, já que ele é baseado em decorators. Para
evitar isso, a regra é que o domínio não importa nada de `@nestjs/*`: o Nest fica restrito a
controllers, módulos e providers, e as regras de negócio continuam testáveis sem ele.
