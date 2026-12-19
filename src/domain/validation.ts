/** Entrada recusada por uma regra do produto. A mensagem pode ser mostrada a quem chamou. */
export class InvalidInputError extends Error {
  override name = "InvalidInputError";
}

/**
 * Texto obrigatório, sem espaços nas pontas. Passar do limite é erro, e não
 * corte: quem gravou precisa saber que o texto não coube.
 */
export function requiredText(value: string, field: string, maxLength: number): string {
  const text = value.trim();
  if (!text) {
    throw new InvalidInputError(`Preencha o campo "${field}".`);
  }
  if (text.length > maxLength) {
    throw new InvalidInputError(
      `O campo "${field}" aceita até ${maxLength} caracteres e recebeu ${text.length}.`,
    );
  }
  return text;
}
