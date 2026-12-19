import { projectSlug } from "./project-slug";
import { InvalidInputError, requiredText } from "./validation";

export type Project = {
  readonly slug: string;
  readonly name: string;
  readonly createdAt: Date;
  /** Onde o trabalho está: pasta, link do repositório ou os dois. */
  readonly location: string | null;
};

export function createProject(name: string, createdAt: Date, location?: string): Project {
  const validName = requiredText(name, "nome do projeto", 100);
  return {
    slug: projectSlug(validName),
    name: validName,
    createdAt,
    location: location?.trim() ? validLocation(location) : null,
  };
}

/** Trocar um local exige dizer qual é o atual, para uma IA não apagar sem saber o que outra gravou. */
export function changeLocation(project: Project, location: string, replaces: string | undefined): Project {
  const next = validLocation(location);
  if (project.location !== null && project.location !== next && project.location !== replaces?.trim()) {
    throw new InvalidInputError(
      `Nada foi salvo: o local atual de "${project.name}" é "${project.location}". Para trocar, informe esse valor como o local a substituir.`,
    );
  }
  return { ...project, location: next };
}

function validLocation(location: string): string {
  // Links de repositório às vezes levam usuário e senha ou token antes do @.
  if (/:\/\/[^\s/@]*:[^\s/@]+@/.test(location)) {
    throw new InvalidInputError("O local tem uma senha ou token no link. Informe o link sem essa parte.");
  }
  return requiredText(location, "local", 500);
}
