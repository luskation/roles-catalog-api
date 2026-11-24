## Decisão

A RN-03 exige recusar um cadastro quando já existe um local da mesma categoria a até 100 m com
nome semelhante, e deixa para mim definir o que é "semelhante". Dividi o problema em duas etapas.
Primeiro, o MongoDB busca os candidatos com `$nearSphere` sobre um índice composto de categoria e
`2dsphere`, que trabalha direto em metros e já ordena por distância. Depois, o domínio compara os
nomes em memória: são considerados semelhantes se forem iguais depois de normalizados (sem
acento, sem stopwords e sem a palavra genérica da categoria), se tiverem as mesmas palavras em
outra ordem ou se a similaridade de Levenshtein for de pelo menos 0,85. Escolhi critérios simples
de explicar e determinísticos, como o escopo pede.

Estudando SGBD na faculdade, reconheci um problema clássico: duas requisições simultâneas podem
verificar ao mesmo tempo que o local não existe e as duas salvarem, uma anomalia conhecida como
write skew. Uma transação do MongoDB não resolveria sozinha, porque as duas só leem e inserem
documentos diferentes, além de exigir replica set e complicar a instalação local. Por isso usei
uma trava em memória por categoria em volta de "verificar e salvar", que na prática é um controle
de concorrência pessimista. Um teste E2E confirma: 5 cadastros idênticos em paralelo resultam em
exatamente um 201 e quatro 409. Se a checagem falhar por erro no banco, o cadastro é recusado
(fail closed), nunca liberado sem verificação.

Aceito duas limitações. A garantia vale para uma única instância da API, o que basta porque o
escopo não prevê deploy; com várias instâncias, seria necessário um lock distribuído. E o critério
de nome não reconhece um mesmo lugar com nomes populares totalmente diferentes, um limite que
preferi documentar a resolver com uma heurística difícil de justificar.
