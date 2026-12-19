import { env } from "cloudflare:workers";
import { runInDurableObject } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import { migrate } from "../../src/storage/schema";
import { Store } from "../../src/storage/store";

const at = new Date("2026-12-17T12:00:00Z");
const write = { id: "n1", source: "claude-code", at };

/** Cada teste usa um objeto novo, com o banco vazio e já migrado. */
async function withStore<T>(run: (store: Store, sql: SqlStorage) => T): Promise<T> {
  const stub = env.BRAIN.getByName(crypto.randomUUID());
  return runInDurableObject(stub, (_instance, state) => run(new Store(state.storage.sql, (fn) => state.storage.transactionSync(fn)), state.storage.sql));
}

describe("migrate", () => {
  it("pode rodar de novo sem refazer nada", async () => {
    const count = await withStore((_store, sql) => {
      migrate(sql);
      return sql.exec<{ n: number }>("SELECT count(*) AS n FROM schema_migrations").one().n;
    });
    expect(count).toBeGreaterThan(0);
  });
});

describe("Store: projetos", () => {
  it("não duplica um projeto escrito de outro jeito", async () => {
    const result = await withStore((store) => [
      store.createProject("Gestão de Férias", at),
      store.createProject("gestao de ferias", at),
      store.listProjects(),
    ]);
    expect(result).toEqual([
      { project: { slug: "gestao-de-ferias", name: "Gestão de Férias", createdAt: at, location: null }, created: true },
      { project: { slug: "gestao-de-ferias", name: "Gestão de Férias", createdAt: at, location: null }, created: false },
      [{ slug: "gestao-de-ferias", name: "Gestão de Férias", createdAt: at, location: null }],
    ]);
  });
});

describe("Store: notas", () => {
  it("grava na versão 1 e lê de volta igual", async () => {
    const [saved, read] = await withStore((store) => {
      store.createProject("Retoma", at);
      const note = store.saveNote("retoma", { title: "Ideia", content: "Texto" }, write);
      return [note, store.readNote("n1")];
    });
    expect(saved).toEqual({
      id: "n1",
      project: "retoma",
      title: "Ideia",
      content: "Texto",
      source: "claude-code",
      createdAt: at,
      version: 1,
      updatedAt: at,
      updatedBy: "claude-code",
    });
    expect(read).toEqual(saved);
  });

  it("devolve null para nota que não existe", async () => {
    expect(await withStore((store) => store.readNote("nada"))).toBeNull();
  });

  it("recusa projeto desconhecido e lista os que existem", async () => {
    await withStore((store) => {
      store.createProject("Retoma", at);
      expect(() => store.saveNote("Retma", { title: "x", content: "x" }, write)).toThrow(
        'O projeto "Retma" não existe. Projetos existentes: Retoma.',
      );
      expect(store.readNote("n1")).toBeNull();
    });
  });

  it("avisa quando ainda não há nenhum projeto", async () => {
    await withStore((store) => {
      expect(() => store.saveNote("Retoma", { title: "x", content: "x" }, write)).toThrow("ainda não há nenhum projeto");
    });
  });
});

describe("Store: contextos", () => {
  const input = { goal: "Lançar a v0.1", pending: ["Criar o banco", "Testar"], nextStep: "Escolher tabelas" };

  it("grava e lê de volta, com as pendências na ordem", async () => {
    const [saved, read] = await withStore((store) => {
      store.createProject("Retoma", at);
      return [store.saveContext("Retoma", input, { ...write, id: "c1" }), store.readContext("c1")];
    });
    expect(saved).toEqual({ id: "c1", project: "retoma", ...input, details: null, source: "claude-code", createdAt: at });
    expect(read).toEqual(saved);
  });

  it("não grava contexto inválido", async () => {
    await withStore((store) => {
      store.createProject("Retoma", at);
      expect(() => store.saveContext("Retoma", { ...input, goal: " " }, { ...write, id: "c1" })).toThrow('"objetivo"');
      expect(store.readContext("c1")).toBeNull();
    });
  });
});

describe("Store: decisões", () => {
  const useFiles = { title: "Guardar em arquivos", reason: "É simples" };
  const useSqlite = { title: "Guardar em SQLite", reason: "Permite busca" };
  const later = new Date("2026-12-18T12:00:00Z");

  it("substitui e mantém as duas gravadas", async () => {
    const [result, previous, replacement] = await withStore((store) => {
      store.createProject("Retoma", at);
      store.recordDecision("Retoma", useFiles, { ...write, id: "d1" });
      const outcome = store.supersedeDecision("d1", useSqlite, { id: "d2", source: "claude-web", at: later });
      return [outcome, store.readDecision("d1"), store.readDecision("d2")];
    });
    expect(previous).toEqual(result.previous);
    expect(replacement).toEqual(result.replacement);
    expect(previous).toMatchObject({ status: "superseded", supersededBy: "d2", supersededAt: later });
    expect(replacement).toMatchObject({ project: "retoma", status: "active", source: "claude-web" });
  });

  it("não mexe na antiga se a nova não puder ser gravada", async () => {
    await withStore((store) => {
      store.createProject("Retoma", at);
      store.recordDecision("Retoma", useFiles, { ...write, id: "d1" });
      store.recordDecision("Retoma", useSqlite, { ...write, id: "d2" });

      // d2 já existe, então a nova falha ao entrar
      expect(() => store.supersedeDecision("d1", useSqlite, { ...write, id: "d2" })).toThrow();
      expect(store.readDecision("d1")).toMatchObject({ status: "active" });
    });
  });

  it("recusa decisão desconhecida ou já substituída", async () => {
    await withStore((store) => {
      store.createProject("Retoma", at);
      expect(() => store.supersedeDecision("d9", useSqlite, write)).toThrow("A decisão d9 não existe.");

      store.recordDecision("Retoma", useFiles, { ...write, id: "d1" });
      store.supersedeDecision("d1", useSqlite, { ...write, id: "d2" });
      expect(() => store.supersedeDecision("d1", useFiles, { ...write, id: "d3" })).toThrow("já foi substituída por d2");
      expect(store.readDecision("d3")).toBeNull();
    });
  });
});

describe("Store: edição de notas", () => {
  const later = new Date("2026-12-18T12:00:00Z");

  async function withNote<T>(run: (store: Store) => T): Promise<T> {
    return withStore((store) => {
      store.createProject("Retoma", at);
      store.saveNote("Retoma", { title: "Plano", content: "v1" }, write);
      return run(store);
    });
  }

  it("sobe a versão e registra quem editou, mantendo a criação", async () => {
    const [result, read] = await withNote((store) => [
      store.updateNote("n1", { title: "Plano", content: "v2" }, 1, { source: "claude-web", at: later }),
      store.readNote("n1"),
    ]);
    expect(result).toEqual({ status: "updated", note: read });
    expect(read).toMatchObject({
      content: "v2",
      version: 2,
      source: "claude-code",
      createdAt: at,
      updatedBy: "claude-web",
      updatedAt: later,
    });
  });

  it("não salva quando a nota mudou depois da leitura", async () => {
    await withNote((store) => {
      store.updateNote("n1", { title: "Plano", content: "da outra IA" }, 1, { source: "claude-web", at: later });

      const stale = store.updateNote("n1", { title: "Plano", content: "atrasada" }, 1, { source: "claude-code", at: later });

      expect(stale).toEqual({ status: "conflict", current: store.readNote("n1") });
      expect(store.readNote("n1")).toMatchObject({ content: "da outra IA", version: 2 });
    });
  });

  it("avisa quando a nota não existe", async () => {
    const result = await withNote((store) => store.updateNote("n9", { title: "x", content: "x" }, 1, { source: "claude-web", at }));
    expect(result).toEqual({ status: "not_found" });
  });

  it("valida o texto novo e quem edita sem gravar nada", async () => {
    await withNote((store) => {
      expect(() => store.updateNote("n1", { title: "Plano", content: " " }, 1, { source: "claude-web", at })).toThrow('"conteúdo"');
      expect(() => store.updateNote("n1", { title: "Plano", content: "v2" }, 1, { source: " ", at })).toThrow('"origem"');
      expect(store.readNote("n1")).toMatchObject({ content: "v1", version: 1 });
    });
  });
});

describe("Store: histórico de notas", () => {
  const day = (n: number) => new Date(`2026-12-${n}T12:00:00Z`);

  it("guarda cada versão anterior, da mais recente para a mais antiga", async () => {
    const revisions = await withStore((store) => {
      store.createProject("Retoma", at);
      store.saveNote("Retoma", { title: "Plano", content: "v1" }, write);
      store.updateNote("n1", { title: "Plano", content: "v2" }, 1, { source: "claude-web", at: day(18) });
      store.updateNote("n1", { title: "Plano final", content: "v3" }, 2, { source: "claude-code", at: day(19) });
      return store.noteRevisions("n1");
    });
    expect(revisions).toEqual([
      { version: 2, title: "Plano", content: "v2", updatedAt: day(18), updatedBy: "claude-web" },
      { version: 1, title: "Plano", content: "v1", updatedAt: at, updatedBy: "claude-code" },
    ]);
  });

  it("não guarda versão quando a edição é recusada", async () => {
    const revisions = await withStore((store) => {
      store.createProject("Retoma", at);
      store.saveNote("Retoma", { title: "Plano", content: "v1" }, write);
      store.updateNote("n1", { title: "Plano", content: "v2" }, 9, { source: "claude-web", at });
      return store.noteRevisions("n1");
    });
    expect(revisions).toEqual([]);
  });
});

describe("Store: local do projeto", () => {
  it("grava na criação, troca depois e lê de volta", async () => {
    await withStore((store) => {
      store.createProject("Loja", at, "C:\\loja");
      expect(store.getProject("loja").location).toBe("C:\\loja");
      store.setProjectLocation("Loja", "D:\\loja", "C:\\loja");
      expect(store.getProject("Loja").location).toBe("D:\\loja");
      expect(() => store.setProjectLocation("Loja", "E:\\loja", "C:\\loja")).toThrow("Nada foi salvo");
      expect(store.getProject("Loja").location).toBe("D:\\loja");
    });
  });
});
