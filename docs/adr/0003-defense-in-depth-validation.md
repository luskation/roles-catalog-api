## Decisão

Estudando para a CompTIA Security+, um dos conceitos que mais me marcou foi o de defesa em profundidade: nunca depender de uma única barreira. Levar isso para a validação fez todo sentido, porque cada camada segura um tipo diferente de problema.

Na borda, uso Zod para checar se o payload veio no formato certo (tipos, campos obrigatórios, enums, tamanhos e intervalos) e devolver 400 quando algo está fora do esperado. De quebra, os mesmos schemas alimentam a documentação OpenAPI, evitando que o código e a doc fiquem desencontrados. Já no domínio, a entidade `Location` e os value objects `Coordinates` e `LocationName` protegem as regras que nunca podem ser quebradas — como a compatibilidade entre categoria e ambiente, que retorna 422 por ser um JSON válido, mas semanticamente incoerente.

Se eu validasse só no Zod, o domínio ficaria exposto quando fosse chamado fora do HTTP, como num script de seed. Se validasse só no domínio, perderia as mensagens de erro por campo e a geração automática da documentação. Também deixo os schemas com `.strict()` para barrar campos inesperados, ajudando a travar tentativas de mass assignment e injeção de operadores do MongoDB.

Assumo o custo de repetir algumas regras nas duas pontas — como faixa de coordenadas e limite de caracteres. É pouca duplicação frente à tranquilidade de saber que o domínio não vai parar num estado inválido só porque uma camada falhou.
