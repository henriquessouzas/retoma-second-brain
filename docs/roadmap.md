# Roadmap

Cada item é uma branch. A ordem pode mudar; o escopo de uma etapa é fechado
antes de ela começar.

## v0.1: núcleo local (lançada em 2026-12-19)

Roda na própria máquina, sem conta na Cloudflare.

- [x] `feature/fundacao`: guia do projeto, TypeScript e testes
- [x] `feature/dominio`: projeto, contexto, decisão e nota
- [x] `feature/armazenamento`: SQLite em um Durable Object
- [x] `feature/versoes`: editar nota exigindo a versão lida, com histórico
- [x] `feature/gravar-e-retomar-por-mcp`: servidor MCP, ferramentas de gravar,
  `resume_project` e `read`
- [x] `feature/buscar-e-exportar`: busca por palavras, sem diferenciar acentos, e
  exportação de tudo para Markdown
- [x] `feature/corrigir-datas-e-plurais-e-ler-historico`: datas no horário de
  Brasília, plural na busca, lista de itens e versões antigas de notas por MCP
- [x] `feature/guardar-local-do-projeto`: pasta ou repositório de cada projeto

## v0.2: online

- [ ] Login com GitHub, restrito ao dono
- [ ] Publicação na Cloudflare, depois de conferir limites e custo do plano
- [ ] Conexão com o Claude no site e no celular

## Depois, se fizer falta

- Busca por significado, se perguntas reais falharem na busca por palavras
