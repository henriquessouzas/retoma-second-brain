# Git flow

| Branch | Sai de | Volta para | Uso |
|---|---|---|---|
| `main` | | | Só versões lançadas, com tag `vX.Y.Z` |
| `develop` | `main` | | Integração das etapas aprovadas |
| `feature/<nome>` | `develop` | `develop` | Uma etapa do roadmap |
| `release/<versão>` | `develop` | `main` e `develop` | Preparar um lançamento |
| `hotfix/<nome>` | `main` | `main` e `develop` | Corrigir uma versão lançada |

Não faça commit direto em `main` ou `develop`. O merge usa `--no-ff`, para a
etapa continuar visível no histórico.

## Uma branch por vez

1. Crie a branch a partir da `develop` atualizada.
2. Faça só o que a etapa pede. O que aparecer de extra vai para o roadmap.
3. Confira tipos e testes.
4. Pare, mostre o que mudou e pergunte se pode continuar.
5. Só depois do sim: faça o merge, apague a branch e comece a próxima.

Aprovar uma etapa não aprova a seguinte. Push, tag e lançamento sempre precisam
de um pedido próprio.

## Commits

- Um commit, uma mudança. Se o título precisa de "e" para ser verdadeiro, divida.
- A branch leva quantos commits pequenos a etapa pedir. Prefira poucas branches:
  junte etapas que só fazem sentido juntas e divida só quando uma parte puder
  ser aprovada e usada sem a outra.
- Código e seus testes vão no mesmo commit, e cada commit passa nos testes.
- Escolha os arquivos pelo nome e releia `git diff --staged`; evite `git add .`.

Formato: `tipo: resumo`, em português, no presente, com até 72 caracteres.
Tipos: `feat`, `fix`, `docs`, `test`, `refactor`, `build`, `chore`.
O corpo é opcional e explica o motivo quando o título não basta.

Todo commit feito com o Claude termina com a coautoria, após uma linha em
branco, com o modelo que de fato participou:

```
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```
