import { DurableObject } from "cloudflare:workers";
import type { ContextInput } from "../domain/context";
import type { DecisionInput } from "../domain/decision";
import type { NoteInput } from "../domain/note";
import { InvalidInputError } from "../domain/validation";
import { migrate } from "./schema";
import { type Item, Store } from "./store";

export type Outcome<T> = { readonly ok: true; readonly value: T } | { readonly ok: false; readonly reason: string };

/**
 * Guarda projetos e itens em SQLite. Um objeto só, para que toda gravação passe pelo mesmo lugar.
 * As gravações devolvem a recusa em vez de lançá-la: um erro que sai do objeto
 * vai para o log com a mensagem inteira, que pode citar o que foi guardado.
 */
export class Brain extends DurableObject<Env> {
  private readonly store: Store;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.store = new Store(ctx.storage.sql, (run) => ctx.storage.transactionSync(run));
    // Nenhuma chamada é atendida antes de o banco estar na versão atual.
    void ctx.blockConcurrencyWhile(async () => migrate(ctx.storage.sql));
  }

  createProject(name: string, location?: string) {
    return attempt(() => this.store.createProject(name, new Date(), location));
  }

  setProjectLocation(project: string, location: string, replaces?: string) {
    return attempt(() => this.store.setProjectLocation(project, location, replaces));
  }

  listProjects() {
    return this.store.listProjects();
  }

  summarizeProject(project: string) {
    return attempt(() => this.store.summarizeProject(project));
  }

  search(query: string, project: string | undefined, limit: number) {
    return attempt(() => this.store.search(query, project, limit));
  }

  listItems(project: string, kind: Item["kind"] | undefined, offset: number, limit: number) {
    return attempt(() => this.store.listItems(project, kind, offset, limit));
  }

  archive() {
    return this.store.archive();
  }

  readItem(id: string) {
    return this.store.readItem(id);
  }

  saveNote(project: string, input: NoteInput, source: string) {
    return attempt(() => this.store.saveNote(project, input, newWrite(source)));
  }

  readNote(id: string) {
    return this.store.readNote(id);
  }

  updateNote(id: string, input: NoteInput, expectedVersion: number, source: string) {
    return attempt(() => this.store.updateNote(id, input, expectedVersion, { source, at: new Date() }));
  }

  noteRevisions(id: string) {
    return this.store.noteRevisions(id);
  }

  saveContext(project: string, input: ContextInput, source: string) {
    return attempt(() => ({
      context: this.store.saveContext(project, input, newWrite(source)),
      hasLocation: this.store.getProject(project).location !== null,
    }));
  }

  readContext(id: string) {
    return this.store.readContext(id);
  }

  recordDecision(project: string, input: DecisionInput, source: string) {
    return attempt(() => this.store.recordDecision(project, input, newWrite(source)));
  }

  supersedeDecision(currentId: string, input: DecisionInput, source: string) {
    return attempt(() => this.store.supersedeDecision(currentId, input, newWrite(source)));
  }

  readDecision(id: string) {
    return this.store.readDecision(id);
  }
}

const newWrite = (source: string) => ({ id: crypto.randomUUID(), source, at: new Date() });

function attempt<T>(run: () => T): Outcome<T> {
  try {
    return { ok: true, value: run() };
  } catch (error) {
    if (error instanceof InvalidInputError) return { ok: false, reason: error.message };
    throw error;
  }
}
