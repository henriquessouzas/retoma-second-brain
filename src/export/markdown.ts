import { localDay } from "../domain/local-time";
import { slugify } from "../domain/project-slug";
import type { ProjectArchive } from "../storage/store";

export type ExportedFile = { readonly path: string; readonly content: string };

/**
 * Um arquivo por item, em pastas por projeto. Os metadados vão no cabeçalho
 * YAML e os itens ligados usam [[links]], que o Obsidian entende.
 */
export function toMarkdownFiles(archives: readonly ProjectArchive[]): ExportedFile[] {
  return archives.flatMap(({ project, contexts, decisions, notes }) => {
    const decisionNames = new Map(decisions.map((d) => [d.id, fileName(d.createdAt, d.title, d.id)]));
    const link = (id: string) => `[[${decisionNames.get(id) ?? id}]]`;
    const file = (path: string, fields: Fields, body: string): ExportedFile => ({
      path: `${project.slug}/${path}.md`,
      content: `${frontmatter(fields)}\n\n${body}\n`,
    });

    return [
      file("projeto", {
        tipo: "projeto",
        nome: project.name,
        criado_em: project.createdAt,
        ...(project.location !== null && { local: project.location }),
      }, `# ${project.name}`),

      ...contexts.map((c) =>
        file(
          `contextos/${fileName(c.createdAt, c.goal, c.id)}`,
          { tipo: "contexto", id: c.id, origem: c.source, criado_em: c.createdAt },
          [
            `# Objetivo\n\n${c.goal}`,
            `## Próximo passo\n\n${c.nextStep}`,
            `## Pendências\n\n${c.pending.map((item) => `- ${item}`).join("\n") || "Nenhuma."}`,
            ...(c.details ? [`## Detalhes\n\n${c.details}`] : []),
          ].join("\n\n"),
        ),
      ),

      ...decisions.map((d) =>
        file(
          `decisoes/${fileName(d.createdAt, d.title, d.id)}`,
          {
            tipo: "decisão",
            id: d.id,
            origem: d.source,
            criado_em: d.createdAt,
            situacao: d.status === "active" ? "em vigor" : "substituída",
            ...(d.status === "superseded" && { substituida_em: d.supersededAt }),
          },
          [
            `# ${d.title}`,
            ...(d.status === "superseded" ? [`Substituída por ${link(d.supersededBy)}`] : []),
            d.reason,
          ].join("\n\n"),
        ),
      ),

      ...notes.flatMap(({ note, revisions }) => {
        const name = fileName(note.createdAt, note.title, note.id);
        return [
          file(
            `notas/${name}`,
            {
              tipo: "nota",
              id: note.id,
              origem: note.source,
              criado_em: note.createdAt,
              versao: note.version,
              editado_em: note.updatedAt,
              editado_por: note.updatedBy,
            },
            `# ${note.title}\n\n${note.content}`,
          ),
          ...revisions.map((r) =>
            file(
              `notas/versoes/${name}-v${r.version}`,
              {
                tipo: "versão antiga de nota",
                id: note.id,
                versao: r.version,
                editado_em: r.updatedAt,
                editado_por: r.updatedBy,
              },
              `# ${r.title}\n\n${r.content}`,
            ),
          ),
        ];
      }),
    ];
  });
}

/** O pedaço do id impede que dois itens com o mesmo título e dia disputem o arquivo. */
const fileName = (createdAt: Date, title: string, id: string) =>
  [localDay(createdAt), slugify(title), id.slice(0, 8)].filter(Boolean).join("-");

type Fields = Record<string, string | number | Date>;

// Uma string JSON também é YAML válido, então aspas e dois-pontos não quebram o cabeçalho.
const frontmatter = (fields: Fields) =>
  [
    "---",
    ...Object.entries(fields).map(
      ([key, value]) => `${key}: ${value instanceof Date ? value.toISOString() : JSON.stringify(value)}`,
    ),
    "---",
  ].join("\n");
