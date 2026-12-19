import { InvalidInputError } from "./validation";

const MAX_LENGTH = 60;

/** Texto só com letras de a a z, números e hífens. Pode ficar vazio. */
export function slugify(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-/, "")
    .slice(0, MAX_LENGTH)
    .replace(/-$/, "");
}

/**
 * Identificador estável de um projeto a partir do nome. Cada IA pode escrever
 * o nome de um jeito ("Loja Virtual", "loja virtual"), e todas precisam chegar
 * ao mesmo projeto.
 */
export function projectSlug(name: string): string {
  const slug = slugify(name);
  if (!slug) {
    throw new InvalidInputError(
      "O nome do projeto precisa ter ao menos uma letra de A a Z ou um número.",
    );
  }
  return slug;
}
