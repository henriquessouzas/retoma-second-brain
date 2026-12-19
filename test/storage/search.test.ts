import { runInDurableObject } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { migrate } from "../../src/storage/schema";
import { Store } from "../../src/storage/store";

const write = (id: string) => ({ id, source: "claude-code", at: new Date("2026-12-18T12:00:00Z") });

/** Banco com itens de dois projetos, um de cada tipo. */
async function withItems<T>(run: (store: Store, sql: SqlStorage) => T): Promise<T> {
  return runInDurableObject(env.BRAIN.getByName(crypto.randomUUID()), (_instance, state) => {
    const sql = state.storage.sql;
    const store = new Store(sql, (fn) => state.storage.transactionSync(fn));
    store.createProject("Loja", write("").at);
    store.createProject("Viagem", write("").at);
    store.saveContext(
      "Loja",
      { goal: "Abrir a loja virtual", pending: ["Revisar o catálogo"], nextStep: "Configurar o frete", details: "O boleto falhou" },
      write("contexto"),
    );
    store.recordDecision("Loja", { title: "Pagamento por Pix", reason: "Taxa menor que a do cartão" }, write("pix"));
    store.saveNote("Loja", { title: "Fornecedores", content: "Contato da Ana" }, write("fornecedores"));
    store.saveNote("Viagem", { title: "Cartão internacional", content: "Avisar o banco" }, write("viagem"));
    return run(store, sql);
  });
}

describe("search", () => {
  it.each([
    ["catalogo", "contexto"],
    ["BOLETO", "contexto"],
    ["frete", "contexto"],
    ["por que pix?", "pix"],
    ["fornec", "fornecedores"],
    ["catálogos", "contexto"],
    ["pagamentos", "pix"],
    ["cartões", "viagem"],
    ["fornecedor", "fornecedores"],
  ])("%j encontra %j primeiro", async (query, id) => {
    expect(await withItems((store) => store.search(query, undefined, 10)[0]?.id)).toBe(id);
  });

  it("procura em todos os projetos ou só em um", async () => {
    const [all, one] = await withItems((store) => [
      store.search("cartão", undefined, 10).map((hit) => hit.id),
      store.search("cartão", "loja", 10).map((hit) => hit.id),
    ]);
    expect(all).toEqual(["viagem", "pix"]); // palavra no título pesa mais
    expect(one).toEqual(["pix"]);
  });

  it("acompanha a edição de uma nota", async () => {
    await withItems((store) => {
      store.updateNote("fornecedores", { title: "Fornecedores", content: "Contato do Bruno" }, 1, write(""));
      expect(store.search("Ana", undefined, 10)).toEqual([]);
      expect(store.search("Bruno", undefined, 10)).toHaveLength(1);
    });
  });

  it("mostra a decisão substituída por último e marcada", async () => {
    await withItems((store) => {
      store.supersedeDecision("pix", { title: "Pagamento por cartão", reason: "Clientes pediram" }, write("cartao"));
      expect(store.search("pagamento pix", "Loja", 10)).toMatchObject([
        { id: "cartao", superseded: false },
        { id: "pix", superseded: true },
      ]);
    });
  });

  it.each(['"', "pix AND", "NEAR(pix", "title:pix*", "-pix"])("não quebra com a sintaxe da busca em %j", async (query) => {
    await withItems((store) => {
      if (query === '"') expect(() => store.search(query, undefined, 10)).toThrow("ao menos uma palavra");
      else expect(store.search(query, undefined, 10).map((hit) => hit.id)).toContain("pix");
    });
  });

  it("indexa o que já estava gravado antes de a busca existir", async () => {
    await withItems((store, sql) => {
      const before = store.search("cartão catálogo contato", undefined, 10);
      sql.exec(
        `DROP TRIGGER contexts_fts_insert; DROP TRIGGER decisions_fts_insert;
         DROP TRIGGER notes_fts_insert; DROP TRIGGER notes_fts_update;
         DROP TABLE items_fts; ALTER TABLE projects DROP COLUMN location;
         DELETE FROM schema_migrations WHERE version >= 5;`,
      );
      migrate(sql);
      expect(before).toHaveLength(4);
      expect(store.search("cartão catálogo contato", undefined, 10)).toEqual(before);
    });
  });
});
