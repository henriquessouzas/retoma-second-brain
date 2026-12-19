import { type Origin, validOrigin } from "./item";
import { InvalidInputError, requiredText } from "./validation";

export type DecisionInput = {
  readonly title: string;
  readonly reason: string;
};

type DecisionBase = Origin & DecisionInput;

export type ActiveDecision = DecisionBase & { readonly status: "active" };

export type SupersededDecision = DecisionBase & {
  readonly status: "superseded";
  readonly supersededBy: string;
  readonly supersededAt: Date;
};

export type Decision = ActiveDecision | SupersededDecision;

export function createDecision(input: DecisionInput, origin: Origin): ActiveDecision {
  return {
    ...validOrigin(origin),
    title: requiredText(input.title, "decisão", 200),
    reason: requiredText(input.reason, "motivo", 2_000),
    status: "active",
  };
}

/**
 * Troca uma decisão por outra. Devolve as duas, que precisam ser gravadas
 * juntas: a antiga continua existindo e aponta para a nova.
 */
export function supersedeDecision(
  current: Decision,
  input: DecisionInput,
  origin: Origin,
): { previous: SupersededDecision; replacement: ActiveDecision } {
  if (current.status === "superseded") {
    throw new InvalidInputError(
      `A decisão "${current.title}" já foi substituída por ${current.supersededBy}. Substitua a que está em vigor.`,
    );
  }
  if (current.project !== origin.project) {
    throw new InvalidInputError("Uma decisão só pode ser substituída por outra do mesmo projeto.");
  }
  if (current.id === origin.id) {
    throw new InvalidInputError("Uma decisão não pode substituir a si mesma.");
  }
  const replacement = createDecision(input, origin);
  return {
    previous: {
      ...current,
      status: "superseded",
      supersededBy: replacement.id,
      supersededAt: replacement.createdAt,
    },
    replacement,
  };
}
