import { describe, expect, it } from "vitest";
import { changeLocation, createProject } from "../../src/domain/project";
import { InvalidInputError } from "../../src/domain/validation";

const now = new Date("2026-12-16T12:00:00Z");

describe("createProject", () => {
  it("guarda o nome como foi escrito, junto do identificador", () => {
    expect(createProject("  Gestão de Férias ", now)).toEqual({
      slug: "gestao-de-ferias",
      name: "Gestão de Férias",
      createdAt: now,
      location: null,
    });
  });

  it.each(["", "   ", "!!!"])("recusa o nome %j", (name) => {
    expect(() => createProject(name, now)).toThrow(InvalidInputError);
  });

  it("aceita 100 caracteres e recusa 101, sem cortar", () => {
    expect(createProject("a".repeat(100), now).name).toHaveLength(100);
    expect(() => createProject("a".repeat(101), now)).toThrow("aceita até 100 caracteres e recebeu 101");
  });
});

describe("local do projeto", () => {
  const project = createProject("Loja", now, " C:\\loja ");

  it("é opcional na criação", () => {
    expect(project.location).toBe("C:\\loja");
    expect(createProject("Loja", now, " ").location).toBeNull();
  });

  it("só troca quando o local atual é informado", () => {
    expect(() => changeLocation(project, "D:\\loja", undefined)).toThrow('o local atual de "Loja" é "C:\\loja"');
    expect(() => changeLocation(project, "D:\\loja", "E:\\outro")).toThrow("Nada foi salvo");
    expect(changeLocation(project, "D:\\loja", "C:\\loja").location).toBe("D:\\loja");
  });

  it("aceita o primeiro local, ou repetir o mesmo, sem informar o atual", () => {
    expect(changeLocation(createProject("Loja", now), "C:\\loja", undefined).location).toBe("C:\\loja");
    expect(changeLocation(project, "C:\\loja", undefined)).toEqual(project);
  });

  it("recusa link com senha ou token, sem repetir o segredo", () => {
    const attempt = () => createProject("Loja", now, "https://ana:valor-de-teste@example.com/loja");
    expect(attempt).toThrow("senha ou token");
    expect(attempt).not.toThrow("valor-de-teste");
    expect(createProject("Loja", now, "git@example.com:ana/loja.git").location).toBe("git@example.com:ana/loja.git");
  });
});
