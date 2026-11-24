## Decisão

Em um dos workshops do programa, os instrutores comentaram que usar os códigos de status HTTP
corretos é um dos detalhes que diferenciam um estagiário de um desenvolvedor júnior ou pleno.
Levei isso a sério e decidi tratar cada resposta da API com a semântica exata da RFC 9110 (e da
RFC 6585, para o 428 e o 429), em vez de resumir tudo em 400 e 500.

Na prática, isso aparece em escolhas que exigiram pensar no significado de cada código. O limite
diário de edição responde 409, e não 429, porque o bloqueio é do estado do recurso ("já editado
hoje") e vale para qualquer cliente, enquanto o 429 indica que um cliente específico fez requisições
demais. Pelo mesmo motivo, quando o Open-Meteo responde 429, a API devolve 503 com `Retry-After`:
quem estourou o limite fomos nós, não o cliente, e repassar o 429 seria informar algo falso. Também
uso 412 e 428 para o controle de concorrência com `If-Match`, e 405 com o header `Allow`.

Todos os erros seguem o formato `application/problem+json` (RFC 9457), com um `type` próprio para
cada erro de negócio, documentado em `docs/errors.md`, e o request ID no campo `instance`, o que
permite localizar a requisição exata nos logs. Em comparação com um JSON de erro inventado por mim,
o padrão é reconhecido por qualquer cliente e ferramenta. As mensagens são estáveis, em inglês, e
nunca expõem detalhes internos: as mensagens cruas do Zod são traduzidas, e o erro 500 é genérico,
com o stack registrado apenas no log, como recomenda a OWASP (A10:2025).

Aceito o custo de manter um mapa de erros, mais testes e mais documentação do que uma API com
status genéricos exigiria, já que é justamente esse cuidado que torna o contrato previsível para
quem consome a API.
