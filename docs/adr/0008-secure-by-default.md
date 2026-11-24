## Decisão

Segurança e DevSecOps são as áreas que mais me interessam, então quis que a API fosse segura por
padrão, mesmo sendo pública e sem autenticação. Usei como referência o OWASP API Security Top 10
(2023) e o OWASP Top 10 (2025), aplicando proteções em camadas, cada uma contra um tipo de abuso.

Contra consumo excessivo de recursos (API4), configurei rate limit com o `@nestjs/throttler`, com um
limite global e limites mais rígidos nas escritas e na previsão do tempo, que consome a cota do
Open-Meteo; o excesso recebe 429 com `Retry-After`. Também limitei o body a 10 KB (413), rejeito
`Content-Type` diferente de JSON (415) e a listagem tem paginação com no máximo 100 itens. Contra
mass assignment (API3) e injeção de operadores do MongoDB, os schemas do Zod usam `.strict()`, que
recusa campos desconhecidos e tipos inesperados, como `{"$ne": null}` no lugar de um texto. Na busca
por nome, o texto do usuário é escapado antes de virar regex e limitado a 50 caracteres, o que
impede que uma expressão maliciosa trave o banco (ReDoS).

Contra configuração insegura (API8), o `helmet` adiciona headers de segurança e remove o
`X-Powered-By`, que entregaria a stack, e o CORS fica desligado até ser liberado por uma lista de
origens no `.env`. Descartei o `*`, que seria aceitável por a API ser pública, mas deixaria qualquer
site escrever nela pelo navegador do visitante. Nos erros, o 500 é genérico e o stack fica só no
log (CWE-209), e se a checagem de duplicidade falhar, o cadastro é recusado (fail closed). Por fim,
o CI roda Semgrep, Gitleaks e `npm audit` em todo pull request, levando a segurança para o início
do processo (shift-left).

Aceito que o rate limit e as demais proteções em memória valem por instância e que um frontend
futuro vai precisar configurar o CORS, já que o objetivo nesta fase é começar fechado e abrir só o
necessário.
