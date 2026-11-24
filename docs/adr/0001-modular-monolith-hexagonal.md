## Decisão

Escolhi um monólito modular com arquitetura hexagonal dentro de cada módulo. Lendo _Fundamentos
da Arquitetura de Software_, aprendi sobre monólito modular e fui além, estudando a arquitetura
hexagonal, e este projeto foi a oportunidade de colocar essa teoria em prática. Além disso, a
combinação atende diretamente aos critérios de arquitetura, acoplamento e encapsulamento:
o domínio fica isolado de framework, banco e validação, e o MongoDB e o Open-Meteo viram
adapters que podem ser trocados sem tocar nas regras de negócio, tão fundamentais no dia a dia de uma equipe de desenvolvimento.

Em comparação com o MVC e com a arquitetura em camadas tradicional (controller → service →
repository), ela evita que a regra de negócio se misture com o acesso a dados. Microsserviços
foram descartados porque o escopo os proíbe e porque seriam overengineering para um único recurso.

Aceito ter mais arquivos e mais camadas do que um CRUD simples exigiria, já que esse custo é
pequeno diante do ganho em desacoplamento e testabilidade, principalmente pensando na evolução
prevista no escopo, que trata a API como a primeira etapa de uma futura rede social, com frontend
e novas funcionalidades. Para não cair em boilerplate, sigo a regra de que uma camada que só
repassa a chamada não deveria existir.
