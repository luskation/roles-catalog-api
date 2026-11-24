## Decisão

Como os commits e pull requests são um critério explícito da avaliação, tratei o histórico do Git
como parte da entrega. Usei o GitHub Flow: uma branch curta por issue, um pull request por branch e
a `main` sempre estável. Descartei o Git Flow, com `develop` e branches de release, por ser pesado
demais para um projeto individual de uma semana.

Os commits seguem o Conventional Commits, em inglês e atômicos, e as tarefas viraram issues com
critérios de aceite e dependências, organizadas num quadro do GitHub Projects. Para não depender só
de disciplina, adicionei duas barreiras: hooks locais com Husky, `lint-staged` e `commitlint`, que
bloqueiam commits fora do padrão, e um ruleset na `main`, que exige pull request e CI verde. Os
hooks podem ser pulados, então a proteção remota é a garantia real.

Para o merge, escolhi o merge commit. Considerei o rebase, pelo histórico linear, e o squash, pela
`main` limpa, mas o squash apagaria os commits atômicos, e o merge commit preserva esses commits e
ainda marca no histórico quais deles vieram de cada pull request.

Aceito um histórico com ramificações, em vez de uma linha reta, já que essas "bolhas" deixam
explícito o limite de cada entrega.
