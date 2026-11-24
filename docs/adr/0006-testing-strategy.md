## Decisão

Um dos instrutores comentou que testes automatizados pesariam bastante na avaliação, então tratei
os testes como parte central da entrega, e não como um extra. Escolhi o Jest por já ter
experiência com ele e por ser o padrão do NestJS, que já integra o `@nestjs/testing`. O Vitest
seria mais rápido, mas exigiria configuração extra para os decorators do Nest.

Organizei os testes em pirâmide. Na base, os testes unitários cobrem o domínio puro, incluindo os
casos de borda: exatamente 100 m, nomes com acento, a virada de 23:59 para 00:00 no fuso de São
Paulo e edições sem mudança. No domínio, apliquei TDD, escrevendo o teste antes do código, o que
aparece no histórico com commits `test:` antes dos `feat:`. No meio, os testes de integração rodam
contra um MongoDB real em memória, com o `mongodb-memory-server`, para validar consultas
geoespaciais, índices, cache TTL e controle otimista. Preferi essa ferramenta ao Testcontainers
porque o escopo exige que o projeto rode sem containers. No topo, os testes E2E exercitam a API
via HTTP com o Supertest, e um deles reproduz o cenário narrativo completo do escopo, da Ana
cadastrando o parque até a exclusão.

Para manter os testes determinísticos, o tempo é controlado por um `FakeClock` e o Open-Meteo é
substituído por um provider falso nos E2E e simulado com o `msw` nos testes do adapter. O CI exige
80% de cobertura e roda a suíte em Linux a cada pull request e em Linux, Windows e macOS na `main`.
Ao final, o projeto tem mais de 500 testes e cerca de 98% de cobertura de linhas.

Aceito que o TDD deixa o início mais lento e que os testes E2E e de integração demoram mais, já que
eles são a prova de que cada regra funciona de verdade, e não só no papel.
