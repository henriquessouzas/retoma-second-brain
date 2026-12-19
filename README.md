# Retoma Second Brain

[![Testes](https://github.com/henriquessouzas/retoma-second-brain/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/henriquessouzas/retoma-second-brain/actions/workflows/ci.yml)
[![Licença MIT](https://img.shields.io/badge/licen%C3%A7a-MIT-blue)](LICENSE)

**Pare um trabalho em uma conversa e retome em outra, sem explicar tudo de novo.**

O Retoma é um servidor [MCP](https://modelcontextprotocol.io) que guarda onde cada
projeto parou, o que já foi decidido e o que falta. Qualquer IA conectada a ele
pode gravar e retomar.

> Por enquanto ele roda só na sua máquina. O acesso pelo site e pelo celular está
> no [roadmap](docs/roadmap.md).

## Como é usar

Ao parar, você pede:

> Vou parar por hoje, salva no Retoma.

Em outra conversa, pergunta:

> Bora continuar a Loja Aurora. Onde eu parei?

E a IA recebe isto do Retoma:

```markdown
# Loja Aurora

Local: C:\projetos\loja-aurora

Última parada: 2026-12-19 10:37 (horário de Brasília), por claude-code (id ee48fdb0-a64f-48fc-9fb3-b17a05011aae)

## Objetivo
Abrir uma loja virtual de camisetas

## Próximo passo
Cotar o frete

## Pendências
- Configurar o frete
- Testar a compra no celular

## Decisões em vigor
- Usar Pix em vez de boleto. Motivo: A taxa é menor (id 758a441d-7f2f-4fc9-8204-9edc710b3382)
```

## Começar

Você precisa do [Node 24](https://nodejs.org) e do Git. Não precisa de conta na
Cloudflare.

**1. Baixe e abra o servidor.** Deixe essa janela aberta enquanto usar.

```sh
git clone https://github.com/henriquessouzas/retoma-second-brain
cd retoma-second-brain
npm ci
npm run dev
```

**2. Em outra janela, conecte o Claude Code.** Só na primeira vez.

```sh
claude mcp add --scope user --transport http retoma http://localhost:8787/mcp
```

**3. Comece uma conversa nova** na pasta do seu projeto e peça, por exemplo:

- "Cria este projeto no Retoma e salva o contexto."
- "Registra a decisão de usar SQLite, porque precisamos de busca."
- "Procura no Retoma o que eu decidi sobre pagamento."

## O que ele guarda

| Item | Para quê |
|---|---|
| **Projeto** | Reúne tudo de um trabalho e diz em que pasta ou repositório ele fica |
| **Contexto** | Retrato de uma parada: objetivo, pendências e próximo passo |
| **Decisão** | O que foi escolhido e por quê |
| **Nota** | Qualquer outra informação |

Todo contexto, decisão e nota leva a data e a IA que gravou. Além disso:

- **Decisão trocada não some.** A antiga aponta para a nova e aparece marcada como
  substituída, para ninguém a tomar como atual.
- **Uma IA não sobrescreve a outra sem saber.** Para editar uma nota é preciso
  informar a versão lida. Se ela mudou nesse meio-tempo, nada é salvo.
- **Notas têm histórico.** As versões antigas continuam disponíveis.

<details>
<summary>Ferramentas MCP</summary>

| Ferramenta | O que faz |
|---|---|
| `list_projects`, `create_project` | Lista e cria projetos |
| `set_project_location` | Guarda a pasta ou o repositório do projeto |
| `save_context` | Guarda onde o trabalho parou |
| `resume_project` | Mostra o resumo para retomar |
| `record_decision`, `replace_decision` | Registra uma decisão ou troca por outra |
| `save_note`, `update_note` | Guarda e edita notas |
| `search` | Busca por palavras, sem diferenciar acentos |
| `list_items` | Lista tudo o que um projeto tem |
| `read` | Lê um item inteiro, ou uma versão antiga de uma nota |

</details>

## Seus dados

Ficam no seu computador, em `.wrangler/state`, dentro da pasta do Retoma. Essa pasta
não vai para o Git, e **apagá-la apaga tudo**.

Para ter uma cópia em Markdown, que abre no Obsidian, exporte com o servidor aberto
para uma pasta nova:

```sh
npm run export ../copia-do-retoma
```

O conteúdo só sai do Retoma quando uma IA conectada o consulta. A partir daí, vale a
política de privacidade dessa IA.

## Limites

- Ele só conhece o que uma IA gravou. As conversas não são lidas.
- A busca é por palavras, não por significado: "pagamento" não acha "cobrança".
- Ainda não há como importar uma exportação de volta.
- Ainda não há login, então o servidor só atende a própria máquina.

## Como funciona

```mermaid
flowchart LR
    ia["Claude Code<br/>ou outro cliente MCP"] -->|MCP| worker["Worker"]
    worker --> objeto["Durable Object<br/>com SQLite"]
    objeto -->|npm run export| pasta["Pasta de Markdown"]
```

Um único objeto guarda os dados e o índice da busca, que são gravados juntos. Por
isso não há fila nem sincronização. Na sua máquina, tudo roda no simulador local da
Cloudflare.

| Pasta | Conteúdo |
|---|---|
| `src/domain` | Regras do produto, sem depender de banco nem de rede |
| `src/storage` | Gravação, busca e histórico em SQLite |
| `src/mcp` | Ferramentas que a IA usa |
| `src/export` | Exportação para Markdown |

Para mexer no código, rode `npm run check`, que confere os tipos e os testes. As
convenções estão em [.claude/CLAUDE.md](.claude/CLAUDE.md).

## Inspiração

A ideia nasceu do estudo do [second-brain-mcp](https://github.com/YudiG12/second-brain-mcp),
de Yudi Ganeko. O código do Retoma é escrito do zero.

## Licença

[MIT](LICENSE)
