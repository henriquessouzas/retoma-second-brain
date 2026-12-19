import { type Context, type ContextInput, createContext } from "../domain/context";
import {
  type ActiveDecision,
  type Decision,
  type DecisionInput,
  type SupersededDecision,
  createDecision,
  supersedeDecision,
} from "../domain/decision";
import { type Note, type NoteInput, createNote } from "../domain/note";
import { type Project, changeLocation, createProject } from "../domain/project";
import { projectSlug } from "../domain/project-slug";
import { InvalidInputError, requiredText } from "../domain/validation";
import { ftsQuery } from "./fts-query";

const requiredSource = (source: string) => requiredText(source, "origem", 60);

export type StoredNote = Note & {
  readonly version: number;
  readonly updatedAt: Date;
  readonly updatedBy: string;
};

export type NoteUpdate =
  | { readonly status: "updated"; readonly note: StoredNote }
  | { readonly status: "conflict"; readonly current: StoredNote }
  | { readonly status: "not_found" };

/** Uma versão anterior de uma nota, como estava antes de ser editada. */
export type NoteRevision = {
  readonly version: number;
  readonly title: string;
  readonly content: string;
  readonly updatedAt: Date;
  readonly updatedBy: string;
};

export type NoteHeading = Pick<StoredNote, "id" | "title" | "updatedAt">;

/** O necessário para retomar um projeto. As listas trazem os mais recentes; os totais dizem se há mais. */
export type ProjectSummary = {
  readonly project: Project;
  readonly context: Context | null;
  readonly decisions: readonly Decision[];
  readonly decisionCount: number;
  readonly notes: readonly NoteHeading[];
  readonly noteCount: number;
};

export type Item =
  | { readonly kind: "context"; readonly item: Context }
  | { readonly kind: "decision"; readonly item: Decision }
  | { readonly kind: "note"; readonly item: StoredNote };

/** Um projeto inteiro, do item mais antigo ao mais novo. */
export type ProjectArchive = {
  readonly project: Project;
  readonly contexts: readonly Context[];
  readonly decisions: readonly Decision[];
  readonly notes: readonly { readonly note: StoredNote; readonly revisions: readonly NoteRevision[] }[];
};

export type SearchHit = {
  readonly kind: Item["kind"];
  readonly id: string;
  readonly project: string;
  readonly title: string;
  readonly excerpt: string;
  /** Só para decisões já trocadas, para ninguém tomar a antiga como atual. */
  readonly superseded: boolean;
};

export type ItemHeading = {
  readonly kind: Item["kind"];
  readonly id: string;
  readonly title: string;
  readonly createdAt: Date;
  readonly superseded: boolean;
};

export type ItemPage = { readonly items: readonly ItemHeading[]; readonly total: number };

// Limites da retomada, que vai inteira para a conversa da IA.
const SUMMARY_DECISIONS = 15;
const SUMMARY_NOTES = 5;

/** Quem grava e quando. O identificador do item novo vem junto. */
export type Write = { readonly id: string; readonly source: string; readonly at: Date };

type HitRow = { kind: Item["kind"]; id: string; project: string; title: string; excerpt: string; superseded: number };
type HeadingRow = { kind: Item["kind"]; id: string; title: string; created_at: string; superseded: number };
type ProjectRow = { slug: string; name: string; created_at: string; location: string | null };
type DecisionRow = {
  id: string;
  project: string;
  title: string;
  reason: string;
  source: string;
  created_at: string;
  status: "active" | "superseded";
  superseded_by: string | null;
  superseded_at: string | null;
};
type ContextRow = {
  id: string;
  project: string;
  goal: string;
  pending: string;
  next_step: string;
  details: string | null;
  source: string;
  created_at: string;
};
type RevisionRow = { version: number; title: string; content: string; updated_at: string; updated_by: string };
type NoteRow = {
  id: string;
  project: string;
  title: string;
  content: string;
  source: string;
  created_at: string;
  version: number;
  updated_at: string;
  updated_by: string;
};

/** Roda `run` inteira ou não roda nada. */
export type Transaction = <T>(run: () => T) => T;

/** Leitura e gravação no SQLite. Não conhece MCP nem a Cloudflare além de `SqlStorage`. */
export class Store {
  constructor(
    private readonly sql: SqlStorage,
    private readonly transaction: Transaction,
  ) {}

  /** Cria o projeto, ou devolve o existente com o mesmo identificador. */
  createProject(name: string, at: Date, location?: string): { project: Project; created: boolean } {
    const project = createProject(name, at, location);
    const existing = this.findProject(project.slug);
    if (existing) return { project: existing, created: false };
    this.sql.exec(
      "INSERT INTO projects (slug, name, created_at, location) VALUES (?, ?, ?, ?)",
      project.slug,
      project.name,
      at.toISOString(),
      project.location,
    );
    return { project, created: true };
  }

  setProjectLocation(projectName: string, location: string, replaces: string | undefined): Project {
    const project = changeLocation(this.getProject(projectName), location, replaces);
    this.sql.exec("UPDATE projects SET location = ? WHERE slug = ?", project.location, project.slug);
    return project;
  }

  listProjects(): Project[] {
    return this.sql.exec<ProjectRow>("SELECT * FROM projects ORDER BY name").toArray().map(toProject);
  }

  saveNote(projectName: string, input: NoteInput, write: Write): StoredNote {
    const project = this.requireProject(projectName);
    const note = createNote(input, { id: write.id, project, source: write.source, createdAt: write.at });
    const at = write.at.toISOString();
    this.sql.exec(
      `INSERT INTO notes (id, project, title, content, source, created_at, version, updated_at, updated_by)
       VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)`,
      note.id,
      note.project,
      note.title,
      note.content,
      note.source,
      at,
      at,
      note.source,
    );
    return { ...note, version: 1, updatedAt: write.at, updatedBy: note.source };
  }

  readNote(id: string): StoredNote | null {
    const row = this.sql.exec<NoteRow>("SELECT * FROM notes WHERE id = ?", id).toArray()[0];
    return row ? toNote(row) : null;
  }

  saveContext(projectName: string, input: ContextInput, write: Write): Context {
    const project = this.requireProject(projectName);
    const context = createContext(input, { id: write.id, project, source: write.source, createdAt: write.at });
    this.sql.exec(
      `INSERT INTO contexts (id, project, goal, pending, next_step, details, source, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      context.id,
      context.project,
      context.goal,
      JSON.stringify(context.pending),
      context.nextStep,
      context.details,
      context.source,
      write.at.toISOString(),
    );
    return context;
  }

  readContext(id: string): Context | null {
    const row = this.sql.exec<ContextRow>("SELECT * FROM contexts WHERE id = ?", id).toArray()[0];
    return row ? toContext(row) : null;
  }

  recordDecision(projectName: string, input: DecisionInput, write: Write): ActiveDecision {
    const project = this.requireProject(projectName);
    const decision = createDecision(input, { id: write.id, project, source: write.source, createdAt: write.at });
    this.insertDecision(decision);
    return decision;
  }

  /** Grava as duas mudanças juntas: se a nova não entrar, a antiga continua em vigor. */
  supersedeDecision(
    currentId: string,
    input: DecisionInput,
    write: Write,
  ): { previous: SupersededDecision; replacement: ActiveDecision } {
    const current = this.readDecision(currentId);
    if (!current) throw new InvalidInputError(`A decisão ${currentId} não existe.`);
    const result = supersedeDecision(current, input, {
      id: write.id,
      project: current.project,
      source: write.source,
      createdAt: write.at,
    });
    this.transaction(() => {
      this.insertDecision(result.replacement);
      this.sql.exec(
        "UPDATE decisions SET status = 'superseded', superseded_by = ?, superseded_at = ? WHERE id = ? AND status = 'active'",
        result.previous.supersededBy,
        result.previous.supersededAt.toISOString(),
        current.id,
      );
    });
    return result;
  }

  readDecision(id: string): Decision | null {
    const row = this.sql.exec<DecisionRow>("SELECT * FROM decisions WHERE id = ?", id).toArray()[0];
    return row ? toDecision(row) : null;
  }

  private insertDecision(decision: ActiveDecision): void {
    this.sql.exec(
      `INSERT INTO decisions (id, project, title, reason, source, created_at, status)
       VALUES (?, ?, ?, ?, ?, ?, 'active')`,
      decision.id,
      decision.project,
      decision.title,
      decision.reason,
      decision.source,
      decision.createdAt.toISOString(),
    );
  }

  /**
   * Sobrescreve a nota só se ela ainda está na versão que quem edita leu.
   * Em conflito nada é salvo, e a nota atual volta para a edição ser refeita.
   */
  updateNote(id: string, input: NoteInput, expectedVersion: number, write: Omit<Write, "id">): NoteUpdate {
    const current = this.readNote(id);
    if (!current) return { status: "not_found" };
    if (current.version !== expectedVersion) return { status: "conflict", current };

    const note = createNote(input, current);
    const updated: StoredNote = {
      ...note,
      version: current.version + 1,
      updatedAt: write.at,
      updatedBy: requiredSource(write.source),
    };
    this.transaction(() => {
      this.sql.exec(
        `INSERT INTO note_revisions (note_id, version, title, content, updated_at, updated_by)
         SELECT id, version, title, content, updated_at, updated_by FROM notes WHERE id = ?`,
        id,
      );
      this.sql.exec(
        `UPDATE notes SET title = ?, content = ?, version = ?, updated_at = ?, updated_by = ?
         WHERE id = ? AND version = ?`,
        updated.title,
        updated.content,
        updated.version,
        updated.updatedAt.toISOString(),
        updated.updatedBy,
        id,
        expectedVersion,
      );
    });
    return { status: "updated", note: updated };
  }

  /** Versões anteriores, da mais recente para a mais antiga. A atual é a de `readNote`. */
  noteRevisions(id: string): NoteRevision[] {
    return this.sql
      .exec<RevisionRow>("SELECT * FROM note_revisions WHERE note_id = ? ORDER BY version DESC", id)
      .toArray()
      .map((row) => ({
        version: row.version,
        title: row.title,
        content: row.content,
        updatedAt: new Date(row.updated_at),
        updatedBy: row.updated_by,
      }));
  }

  summarizeProject(projectName: string): ProjectSummary {
    const project = this.getProject(projectName);
    const { slug } = project;
    const count = (query: string) => this.sql.exec<{ n: number }>(query, slug).one().n;
    // rowid desempata gravações feitas no mesmo milissegundo
    const context = this.sql
      .exec<ContextRow>("SELECT * FROM contexts WHERE project = ? ORDER BY created_at DESC, rowid DESC LIMIT 1", slug)
      .toArray()[0];
    return {
      project,
      context: context ? toContext(context) : null,
      decisions: this.sql
        .exec<DecisionRow>(
          "SELECT * FROM decisions WHERE project = ? AND status = 'active' ORDER BY created_at DESC, rowid DESC LIMIT ?",
          slug,
          SUMMARY_DECISIONS,
        )
        .toArray()
        .map(toDecision),
      decisionCount: count("SELECT count(*) AS n FROM decisions WHERE project = ? AND status = 'active'"),
      notes: this.sql
        .exec<NoteRow>(
          "SELECT * FROM notes WHERE project = ? ORDER BY updated_at DESC, rowid DESC LIMIT ?",
          slug,
          SUMMARY_NOTES,
        )
        .toArray()
        .map(toNote)
        .map(({ id, title, updatedAt }) => ({ id, title, updatedAt })),
      noteCount: count("SELECT count(*) AS n FROM notes WHERE project = ?"),
    };
  }

  /** Busca por palavras, dos mais relevantes para os menos. Sem `projectName`, procura em todos os projetos. */
  search(query: string, projectName: string | undefined, limit: number): SearchHit[] {
    const match = ftsQuery(query);
    if (!match) throw new InvalidInputError("Informe ao menos uma palavra de duas letras ou mais para buscar.");
    const project = projectName === undefined ? null : this.requireProject(projectName);
    return this.sql
      .exec<HitRow>(
        `SELECT f.kind, f.id, p.name AS project, f.title,
           snippet(items_fts, 4, '', '', '…', 24) AS excerpt,
           coalesce(d.status = 'superseded', 0) AS superseded
         FROM items_fts f
         JOIN projects p ON p.slug = f.project
         LEFT JOIN decisions d ON d.id = f.id
         WHERE items_fts MATCH ?1 AND (?2 IS NULL OR f.project = ?2)
         ORDER BY superseded, bm25(items_fts, 0, 0, 0, 2.0, 1.0), f.rowid DESC
         LIMIT ?3`,
        match,
        project,
        limit,
      )
      .toArray()
      .map((row) => ({ ...row, superseded: row.superseded === 1 }));
  }

  /** Títulos de tudo o que o projeto tem, do mais novo ao mais antigo, em páginas. */
  listItems(projectName: string, kind: Item["kind"] | undefined, offset: number, limit: number): ItemPage {
    const slug = this.requireProject(projectName);
    const items = `(
      SELECT 'context' AS kind, id, goal AS title, created_at, 0 AS superseded FROM contexts WHERE project = ?1
      UNION ALL SELECT 'decision', id, title, created_at, status = 'superseded' FROM decisions WHERE project = ?1
      UNION ALL SELECT 'note', id, title, created_at, 0 FROM notes WHERE project = ?1
    ) WHERE (?2 IS NULL OR kind = ?2)`;
    const only = kind ?? null;
    return {
      items: this.sql
        .exec<HeadingRow>(`SELECT * FROM ${items} ORDER BY created_at DESC, id LIMIT ?3 OFFSET ?4`, slug, only, limit, offset)
        .toArray()
        .map((row) => ({
          kind: row.kind,
          id: row.id,
          title: row.title,
          createdAt: new Date(row.created_at),
          superseded: row.superseded === 1,
        })),
      total: this.sql.exec<{ n: number }>(`SELECT count(*) AS n FROM ${items}`, slug, only).one().n,
    };
  }

  /** Os identificadores são únicos entre os tipos, então quem lê não precisa saber qual é. */
  readItem(id: string): Item | null {
    const context = this.readContext(id);
    if (context) return { kind: "context", item: context };
    const decision = this.readDecision(id);
    if (decision) return { kind: "decision", item: decision };
    const note = this.readNote(id);
    return note ? { kind: "note", item: note } : null;
  }

  /** Tudo o que está guardado, inclusive decisões substituídas e versões antigas de notas. */
  archive(): ProjectArchive[] {
    return this.listProjects().map((project) => ({
      project,
      contexts: this.sql
        .exec<ContextRow>("SELECT * FROM contexts WHERE project = ? ORDER BY created_at, rowid", project.slug)
        .toArray()
        .map(toContext),
      decisions: this.sql
        .exec<DecisionRow>("SELECT * FROM decisions WHERE project = ? ORDER BY created_at, rowid", project.slug)
        .toArray()
        .map(toDecision),
      notes: this.sql
        .exec<NoteRow>("SELECT * FROM notes WHERE project = ? ORDER BY created_at, rowid", project.slug)
        .toArray()
        .map((row) => ({ note: toNote(row), revisions: this.noteRevisions(row.id) })),
    }));
  }

  private findProject(slug: string): Project | null {
    const row = this.sql.exec<ProjectRow>("SELECT * FROM projects WHERE slug = ?", slug).toArray()[0];
    return row ? toProject(row) : null;
  }

  /** Aceita o nome ou o identificador. Projeto desconhecido é erro, para um nome errado não criar outro projeto. */
  getProject(name: string): Project {
    const project = this.findProject(projectSlug(name));
    if (project) return project;
    const known = this.listProjects().map((p) => p.name);
    throw new InvalidInputError(
      known.length
        ? `O projeto "${name}" não existe. Projetos existentes: ${known.join(", ")}.`
        : `O projeto "${name}" não existe, e ainda não há nenhum projeto. Crie um antes de gravar.`,
    );
  }

  private requireProject(name: string): string {
    return this.getProject(name).slug;
  }
}

const toProject = (row: ProjectRow): Project => ({
  slug: row.slug,
  name: row.name,
  createdAt: new Date(row.created_at),
  location: row.location,
});

const toNote = (row: NoteRow): StoredNote => ({
  id: row.id,
  project: row.project,
  title: row.title,
  content: row.content,
  source: row.source,
  createdAt: new Date(row.created_at),
  version: row.version,
  updatedAt: new Date(row.updated_at),
  updatedBy: row.updated_by,
});

const toContext = (row: ContextRow): Context => ({
  id: row.id,
  project: row.project,
  goal: row.goal,
  pending: JSON.parse(row.pending) as string[],
  nextStep: row.next_step,
  details: row.details,
  source: row.source,
  createdAt: new Date(row.created_at),
});

function toDecision(row: DecisionRow): Decision {
  const base = {
    id: row.id,
    project: row.project,
    title: row.title,
    reason: row.reason,
    source: row.source,
    createdAt: new Date(row.created_at),
  };
  if (row.status === "active") return { ...base, status: "active" };
  if (row.superseded_by === null || row.superseded_at === null) {
    throw new Error(`A decisão ${row.id} está substituída, mas sem indicar a substituta.`);
  }
  return { ...base, status: "superseded", supersededBy: row.superseded_by, supersededAt: new Date(row.superseded_at) };
}
