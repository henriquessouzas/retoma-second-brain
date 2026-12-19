# Retoma Second Brain

Um second brain de continuidade, acessível por MCP: pare um trabalho em uma IA
e retome em outra, sabendo onde parou, o que já foi decidido e o que falta.

> Em desenvolvimento. Já funciona na própria máquina; o acesso pelo site e pelo
> celular ainda não existe.

## Como usar

Precisa do Node 24. Não precisa de conta na Cloudflare.

```sh
git clone -b develop https://github.com/henriquessouzas/retoma-second-brain
cd retoma-second-brain
npm ci
npm run dev
```

Com o servidor aberto, adicione-o ao Claude Code uma vez:

```sh
claude mcp add --scope user --transport http retoma http://localhost:8787/mcp
```

Depois é só pedir na conversa:

- "Cria o projeto Loja no Retoma e salva o contexto."
- "Retoma o projeto Loja."
- "Registra a decisão de usar SQLite, porque precisamos de busca."
- "Procura no Retoma o que eu decidi sobre pagamento."

## Exportar

Com o servidor aberto, grava tudo em Markdown em uma pasta nova, que você pode
abrir no Obsidian:

```sh
npm run export ../copia-do-retoma
```

Vão um arquivo por item, as decisões substituídas e as versões antigas das notas.

## Ferramentas

| Ferramenta | O que faz |
|---|---|
| `list_projects`, `create_project` | Lista e cria projetos |
| `set_project_location` | Guarda a pasta ou o repositório do projeto |
| `save_context` | Guarda onde o trabalho parou |
| `resume_project` | Mostra onde o projeto fica, objetivo, próximo passo, pendências, decisões em vigor e notas recentes |
| `record_decision`, `replace_decision` | Registra uma decisão ou troca por outra, sem apagar a antiga |
| `save_note`, `update_note` | Guarda e edita notas, sem sobrescrever mudança de outra IA |
| `search` | Busca por palavras, sem diferenciar acentos |
| `list_items` | Lista tudo o que um projeto tem |
| `read` | Lê um item inteiro, ou uma versão antiga de uma nota |

## Limites

- O Retoma só conhece o que uma IA gravou. Ele não lê as conversas.
- A busca é por palavras, não por significado: "pagamento" não acha "cobrança".
- Os dados ficam em `.wrangler/state`, na pasta do projeto. Apagar essa pasta
  apaga tudo, então exporte antes. Ainda não há como importar uma exportação.
- Ainda não há login, então o servidor só atende a própria máquina.

## Inspiração

A ideia nasceu do estudo do [second-brain-mcp](https://github.com/YudiG12/second-brain-mcp),
de Yudi Ganeko. O código do Retoma é escrito do zero.

## Licença

[MIT](LICENSE).
